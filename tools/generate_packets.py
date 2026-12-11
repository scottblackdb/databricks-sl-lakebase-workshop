#!/usr/bin/env python3
"""Generate deterministic, entirely synthetic workshop packets and seed data.

Run from the repository root:
    uv run --with reportlab --with pillow python tools/generate_packets.py
"""

from __future__ import annotations

import json
import random
import shutil
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
PACKETS = ROOT / "packets"
SEED = ROOT / "server" / "seed"
SEED_VALUE = 42
RNG = random.Random(SEED_VALUE)

PAGE_W, PAGE_H = letter
SCAN_W, SCAN_H = 1700, 2200
FOOTER = "SYNTHETIC DOCUMENT FOR TRAINING USE ONLY — NOT A REAL RECORD"
AGENCY = "Riverton Department of Health & Human Services (fictional state)"
COUNTIES = ["Alder", "Birch", "Cedar", "Dogwood", "Elm", "Fir", "Juniper", "Maple"]
CATEGORIES = [
    "caregiver_child",
    "medically_frail",
    "veteran_total_disability",
    "pregnancy_postpartum",
    "tribal_member",
    "inpatient_hardship",
    "treatment_program",
]
CATEGORY_LABELS = {
    "caregiver_child": "Parent or caretaker of a child age 13 or under",
    "medically_frail": "Medically frail or special medical needs",
    "veteran_total_disability": "Veteran with a total disability rating",
    "pregnancy_postpartum": "Pregnant or postpartum",
    "tribal_member": "American Indian or Alaska Native",
    "inpatient_hardship": "Short-term hardship for inpatient care",
    "treatment_program": "Drug or alcohol treatment program",
}
CONDITION_TEXT = {
    "blind_or_disabled": "Blindness or a disabling physical condition",
    "substance_use_disorder": "Substance use disorder requiring ongoing treatment",
    "disabling_mental_disorder": "Disabling mental disorder",
    "adl_impairment": "Disability impairing activities of daily living",
    "serious_complex_condition": "Serious or complex medical condition",
}
MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]
APPLICANT_NAMES = [
    "Maria L. Gonzalez", "James R. Okafor", "Elena M. Petrova", "Darius J. Coleman",
    "Priya K. Nair", "Thomas E. Barrett", "Aisha N. Rahman", "Miguel A. Santos",
    "Nora B. Higgins", "Daniel K. Foster", "Leah S. Abram", "Owen P. Murphy",
    "Renee C. Dupont", "Malik T. Johnson", "Sofia R. Vega", "Henry W. Lind",
    "June A. Nakamura", "Peter D. Nowak", "Alma G. Ruiz", "Victor H. Chen",
    "Nadia F. Hassan", "Calvin J. Brooks", "Iris M. Dalton", "Andre L. Baptiste",
    "Morgan E. Reed", "Tessa W. Kim", "Ruben D. Ortiz", "Clara J. Bennett",
    "Malcolm S. Price", "Anika R. Bose", "Graham T. Wells", "Lena C. Marino",
    "Hugo B. Torres", "Daphne K. West", "Simon A. Fletcher", "Ruth N. Delgado",
    "Ethan P. Mercer", "Amara J. Eze", "Lucas M. Hart", "Beatrix C. Nolan",
    "Samir D. Ali", "Harriet L. Shaw", "Felix R. Moss", "Camille A. Roy",
    "Jonah T. Pierce", "Bianca S. Luna", "Arthur N. Hayes", "Willa K. Stone",
]
CHILD_NAMES = [
    "Elena R. Gonzalez", "Theo J. Okafor", "Maya S. Petrova", "Lucas D. Coleman",
    "Avery P. Nair", "Chloe E. Barrett", "Sam N. Rahman", "Isla A. Santos",
    "Bennett L. Foster", "Mila C. Dupont", "Arlo T. Johnson", "Nina R. Vega",
    "Oliver A. Nakamura", "Eva D. Nowak", "Leo G. Ruiz", "Grace H. Chen",
    "Max F. Hassan", "Zoe J. Brooks", "Ian M. Dalton", "Lily L. Baptiste",
    "Noah E. Reed", "Ruby W. Kim", "Adam D. Ortiz",
]
CO_PARENTS = [
    "Luis A. Gonzalez", "Adaeze Okafor", "Viktor Petrova", "Monique Coleman",
    "Arun Nair", "Caroline Barrett", "Omar Rahman", "Lucia Santos",
]
PROVIDERS = ["Morgan Ellis", "Riley Shah", "Jordan Bennett", "Taylor Okafor", "Casey Lin"]
CASEWORKERS = ["Avery Collins", "Blake Rivera", "Cameron Shah", "Devon Osei", "Emery Park", "Finley Brooks"]


@dataclass
class VisualLine:
    text: str = ""
    kind: str = "field"
    label: str = ""
    value: str = ""
    wide: bool = False


@dataclass
class BoxPlacement:
    line: VisualLine
    x: float
    top: float
    width: float
    height: float
    value_lines: list[str]


@dataclass
class DocSpec:
    doc_type: str
    title: str
    header: str
    subheader: str
    ground_truth: dict[str, Any]
    lines: list[VisualLine] = field(default_factory=list)
    scanned: bool = False
    low_quality: bool = False
    rotation: float = 0.8


def d(value: str) -> date:
    return date.fromisoformat(value)


def iso(value: date) -> str:
    return value.isoformat()


def add_months(value: date, months: int) -> date:
    """UTC-calendar-equivalent of the TypeScript addMonths helper."""
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    if month == 12:
        next_month = date(year + 1, 1, 1)
    else:
        next_month = date(year, month + 1, 1)
    last_day = (next_month - timedelta(days=1)).day
    return date(year, month, min(value.day, last_day))


def printed_date(value: date, variant: int) -> str:
    if variant % 2:
        return f"{MONTHS[value.month - 1]} {value.day}, {value.year}"
    return f"{value.month:02d}/{value.day:02d}/{value.year}"


def field_line(label: str, value: Any, *, wide: bool = False) -> VisualLine:
    return VisualLine(kind="field", label=label, value=str(value), wide=wide)


def base_truth(
    doc_type: str,
    person_name: str,
    person_dob: date | None,
    document_date: date,
    signature_present: bool,
    issuer_name: str,
) -> dict[str, Any]:
    truth: dict[str, Any] = {
        "doc_type": doc_type,
        "person_name": person_name,
        "document_date": iso(document_date),
        "signature_present": signature_present,
        "issuer_name": issuer_name,
        "requested_exemption": "none",
    }
    if person_dob is not None:
        truth["person_dob"] = iso(person_dob)
    # Keep the sample's intuitive field order without relying on sort ordering.
    ordered: dict[str, Any] = {}
    for key in ["doc_type", "person_name", "person_dob", "document_date", "signature_present", "issuer_name", "requested_exemption"]:
        if key in truth:
            ordered[key] = truth[key]
    return ordered


def request_form(case: dict[str, Any], *, signed: bool = True, checked: str | None = None,
                 person_name: str | None = None, person_dob: date | None = None,
                 scanned: bool = False) -> DocSpec:
    applicant = case["applicant"]
    submitted = d(case["submittedDate"])
    name = person_name or applicant["fullName"]
    dob = person_dob or d(applicant["dob"])
    signed_on = submitted - timedelta(days=2)
    selected = checked or case["requestedCategory"]
    truth = base_truth("exemption_request_form", name, dob, signed_on, signed, AGENCY)
    truth.update({
        "medicaid_id": applicant["medicaidId"],
        "county": applicant["county"],
        "requested_exemption": selected,
    })
    v = case["_sequence"]
    lines = [
        field_line("Applicant full name", name),
        field_line("Date of birth", printed_date(dob, v)),
        field_line("Medicaid ID", applicant["medicaidId"]),
        field_line("County of residence", f"{applicant['county']} County"),
        field_line("Street address", f"{120 + v} {COUNTIES[v % 8]} Lane, Riverton", wide=True),
    ]
    choices = []
    for category in CATEGORIES:
        mark = "X" if category == selected else " "
        choices.append(f"[{mark}] {CATEGORY_LABELS[category]}")
    lines.append(VisualLine("\n".join(choices), "checkbox_group", "Exemption category requested (check one)", wide=True))
    lines.extend([
        VisualLine(name if signed else "", "signature"),
        field_line("Date signed", printed_date(signed_on, v + 1)),
    ])
    return DocSpec(
        "exemption_request_form", "Community Engagement Exemption Request", AGENCY,
        "Fictional jurisdiction • H.R. 1 §71119 training form • 80 hours/month",
        truth, lines, scanned=scanned, rotation=0.65 + (v % 4) * 0.2,
    )


def evidence_doc(case: dict[str, Any], variant: str = "clean", *, scanned: bool = False,
                 low_quality: bool = False) -> DocSpec:
    applicant = case["applicant"]
    seq = case["_sequence"]
    category = case["requestedCategory"]
    submitted = d(case["submittedDate"])
    effective = d(case["effectiveMonth"] + "-01")
    name = applicant["fullName"]
    dob = d(applicant["dob"])
    signed = True
    doc_date = submitted - timedelta(days=12)
    v = seq

    if category == "caregiver_child":
        child_name = CHILD_NAMES[(seq - 1) % len(CHILD_NAMES)]
        child_dob = date(2014 + seq % 6, (seq * 3) % 12 + 1, (seq * 5) % 25 + 1)
        if variant == "child_15":
            child_dob = date(effective.year - 15, effective.month, 1)
        elif variant == "child_turns_14":
            child_dob = date(2013, 3, 15)
        issuer = "Riverton Office of Vital Records (fictional state)"
        parent_names = f"{name}; {CO_PARENTS[(seq - 1) % len(CO_PARENTS)]}"
        truth = base_truth("birth_certificate", child_name, child_dob, doc_date, True, issuer)
        truth["parent_names"] = parent_names
        lines = [
            field_line("Child full name", child_name),
            field_line("Child date of birth", printed_date(child_dob, v)),
            field_line("Place of birth", f"{applicant['county']} County, Riverton (fictional state)", wide=True),
            field_line("Parent 1", name),
            field_line("Parent 2", CO_PARENTS[(seq - 1) % len(CO_PARENTS)]),
            field_line("Certificate issue date", printed_date(doc_date, v + 1)),
            VisualLine("R. V. Registrar", "signature"),
        ]
        return DocSpec("birth_certificate", "Certificate of Live Birth — Training Copy", issuer,
                       "Fictional vital record • No official seal • Fictional registration",
                       truth, lines, scanned, low_quality, 0.7 + (v % 4) * 0.2)

    if category == "medically_frail":
        if variant in {"name_mismatch", "married_name"}:
            parts = name.split()
            if variant == "name_mismatch":
                name = f"Casey {parts[-1]}"
            else:
                name = f"{parts[0]} {parts[-2] if len(parts) > 2 else 'M.'} Whitfield"
        elif variant == "reversed_name":
            parts = name.split()
            middle = parts[1] if len(parts) > 2 else "M."
            name = f"{parts[-1]}, {parts[0]} {middle}"
        if variant == "conflicting_dob":
            dob = dob + timedelta(days=1)
        if variant == "expired_physician" or variant == "expired_second":
            doc_date = submitted - timedelta(days=112)
        else:
            doc_date = submitted - timedelta(days=20)
        if variant == "unsigned_physician":
            signed = False
        condition = list(CONDITION_TEXT)[(seq - 1) % len(CONDITION_TEXT)]
        duration = 6 if seq % 4 == 0 else 12
        provider = PROVIDERS[(seq - 1) % len(PROVIDERS)]
        issuer = f"Riverton Community Clinic — Dr. {provider} (fictional)"
        truth = base_truth("physician_certification", name, dob, doc_date, signed, issuer)
        truth.update({"condition_category": condition, "expected_duration_months": duration})
        lines = [
            field_line("Patient name", name),
            field_line("Patient date of birth", printed_date(dob, v)),
            field_line("Qualifying condition", CONDITION_TEXT[condition], wide=True),
            field_line("Provider", f"Dr. {provider}, Riverton Community Clinic (fictional)", wide=True),
            field_line("Expected duration", "12 months or longer" if duration == 12 else "6 months"),
            field_line("NPI-like provider number", f"RV-NPI-{900000 + seq:06d}"),
            field_line("Date certified", printed_date(doc_date, v + 1)),
            VisualLine(provider if signed else "", "signature"),
        ]
        return DocSpec("physician_certification", "Physician Certification of Medical Frailty", issuer,
                       "Fictional provider and identifier • For synthetic training only",
                       truth, lines, scanned, low_quality, 0.8 + (v % 3) * 0.2)

    if category == "veteran_total_disability":
        rating, tdiu = 100, False
        if variant == "va_70":
            rating = 70
        elif variant == "va_tdiu":
            rating, tdiu = 80, True
        issuer = "Veterans Benefits Office (fictional)"
        truth = base_truth("va_benefit_letter", name, dob, doc_date, True, issuer)
        truth.update({"combined_rating_percent": rating, "individual_unemployability": tdiu})
        lines = [
            field_line("Veteran name", name),
            field_line("Veteran date of birth", printed_date(dob, v)),
            field_line("Combined disability rating", f"{rating}%"),
            field_line("Individual unemployability — paid at 100% rate", "Yes" if tdiu else "No"),
            VisualLine(f"This letter verifies the combined rating and payment status shown above.", "note"),
            field_line("Letter date", printed_date(doc_date, v + 1)),
            VisualLine("Riley Bennett", "signature"),
        ]
        return DocSpec("va_benefit_letter", "Veterans Benefits Rating Summary", issuer,
                       "Fictional benefits office • Not issued by the U.S. Department of Veterans Affairs",
                       truth, lines, scanned, low_quality, 0.75 + (v % 4) * 0.18)

    if category == "pregnancy_postpartum":
        expected_delivery: date | None = effective + timedelta(days=60)
        delivery: date | None = None
        if variant == "pregnancy_passed":
            expected_delivery = submitted - timedelta(days=15)
        elif variant == "postpartum_11mo":
            expected_delivery = None
            delivery = add_months(effective, -11)
        elif variant == "postpartum_expired":
            expected_delivery = None
            delivery = add_months(effective, -14)
        provider = PROVIDERS[(seq + 1) % len(PROVIDERS)]
        issuer = f"Riverton Prenatal Care Center — Dr. {provider} (fictional)"
        truth = base_truth("pregnancy_verification", name, dob, doc_date, True, issuer)
        if expected_delivery is not None:
            truth["expected_delivery_date"] = iso(expected_delivery)
        if delivery is not None:
            truth["delivery_date"] = iso(delivery)
        lines = [
            field_line("Patient name", name),
            field_line("Patient date of birth", printed_date(dob, v)),
            field_line("Expected delivery date", printed_date(expected_delivery, v) if expected_delivery else "Not stated"),
            field_line("Delivered on", printed_date(delivery, v + 1) if delivery else "Not stated"),
            field_line("Provider", f"Dr. {provider}, Riverton Prenatal Care Center (fictional)", wide=True),
            field_line("Verification date", printed_date(doc_date, v + 1)),
            VisualLine(provider, "signature"),
        ]
        return DocSpec("pregnancy_verification", "Pregnancy / Postpartum Verification", issuer,
                       "Fictional medical provider • Synthetic verification",
                       truth, lines, scanned, low_quality, 0.7 + (v % 4) * 0.2)

    if category == "tribal_member":
        if variant == "married_name":
            parts = name.split()
            name = f"{parts[0]} {parts[-2] if len(parts) > 2 else 'M.'} Whitfield"
        issuer = "Riverbend Band of the Northern Nation (fictional)"
        enrollment = f"RB-RN-{202600 + seq:06d}"
        truth = base_truth("tribal_enrollment", name, dob, doc_date, True, issuer)
        truth["enrollment_number"] = enrollment
        lines = [
            field_line("Member name", name),
            field_line("Member date of birth", printed_date(dob, v)),
            field_line("Tribe", issuer, wide=True),
            field_line("Enrollment number", enrollment),
            field_line("Letter date", printed_date(doc_date, v + 1)),
            VisualLine("Morgan Cedar", "signature"),
        ]
        return DocSpec("tribal_enrollment", "Tribal Enrollment Verification", issuer,
                       "Fictional tribe and enrollment authority • Synthetic membership record",
                       truth, lines, scanned, low_quality, 0.8 + (v % 3) * 0.2)

    if category == "inpatient_hardship":
        admission = effective - timedelta(days=3)
        discharge = effective + timedelta(days=2)
        inpatient = True
        if variant == "er_visit":
            admission = effective
            discharge = effective
            inpatient = False
        elif variant == "inpatient_spanning":
            admission = effective - timedelta(days=4)
            discharge = effective + timedelta(days=3)
        elif variant == "inpatient_discharge_boundary":
            admission = effective - timedelta(days=4)
            discharge = effective
        issuer = f"{applicant['county']} County Regional Hospital (fictional)"
        doc_date = discharge
        truth = base_truth("hospital_discharge", name, dob, doc_date, True, issuer)
        truth.update({
            "admission_date": iso(admission), "discharge_date": iso(discharge),
            "inpatient_stay": inpatient,
        })
        lines = [
            field_line("Patient name", name),
            field_line("Patient date of birth", printed_date(dob, v)),
            field_line("Facility", issuer, wide=True),
            field_line("Admission type", "Inpatient" if inpatient else "Emergency department visit — not admitted", wide=True),
            field_line("Admission date", printed_date(admission, v)),
            field_line("Discharge date", printed_date(discharge, v + 1)),
            VisualLine("Discharge summary prepared by the fictional hospital records office.", "note"),
            VisualLine("Taylor Reed", "signature"),
        ]
        return DocSpec("hospital_discharge", "Hospital Discharge Summary", issuer,
                       "Fictional hospital • No real patient information",
                       truth, lines, scanned, low_quality, 0.7 + (v % 4) * 0.2)

    if category == "treatment_program":
        enrolled = variant != "treatment_discharged"
        if variant == "treatment_old":
            doc_date = submitted - timedelta(days=75)
        else:
            doc_date = submitted - timedelta(days=15)
        program = f"{applicant['county']} Recovery & Wellness Program (fictional)"
        admission = submitted - timedelta(days=120)
        truth = base_truth("treatment_enrollment", name, dob, doc_date, True, program)
        truth.update({"program_admission_date": iso(admission), "currently_enrolled": enrolled})
        status = ("Currently enrolled and actively participating" if enrolled
                  else f"Discharged on {printed_date(submitted - timedelta(days=20), v)}; no longer enrolled")
        lines = [
            field_line("Participant name", name),
            field_line("Participant date of birth", printed_date(dob, v + 1)),
            field_line("Program", program, wide=True),
            field_line("Participation status", status, wide=True),
            field_line("Program admission date", printed_date(admission, v)),
            field_line("Letter date", printed_date(doc_date, v + 1)),
            VisualLine("Jordan Avery", "signature"),
        ]
        return DocSpec("treatment_enrollment", "Treatment Program Enrollment Letter", program,
                       "Fictional addiction treatment and rehabilitation program",
                       truth, lines, scanned, low_quality, 0.8 + (v % 3) * 0.2)

    raise ValueError(f"Unsupported category: {category}")


def pay_stub(case: dict[str, Any]) -> DocSpec:
    applicant = case["applicant"]
    submitted = d(case["submittedDate"])
    pay_date = submitted - timedelta(days=7)
    employer = "Maple Grove Home Goods (fictional)"
    truth = base_truth("other", applicant["fullName"], None, pay_date, False, employer)
    lines = [
        field_line("Employee name", applicant["fullName"]),
        field_line("Employer", employer, wide=True),
        field_line("Pay period", f"{printed_date(pay_date - timedelta(days=14), 0)} – {printed_date(pay_date, 1)}", wide=True),
        field_line("Pay date", printed_date(pay_date, 1)),
        field_line("Gross pay", "$1,248.00"),
        field_line("Net pay", "$1,012.46"),
        field_line("Hours this pay period", "62.50"),
        VisualLine("Distractor document: not evidence for the requested exemption.", "note"),
    ]
    return DocSpec("other", "Earnings Statement / Pay Stub", employer,
                   "Fictional employer and wages • Synthetic payroll document", truth, lines)


def default_dob(seq: int) -> date:
    age = 22 + (seq * 7) % 40
    return date(2027 - age, (seq * 3) % 12 + 1, (seq * 7) % 26 + 1)


def case_shell(set_name: str, seq: int, category: str, expected: str,
               planted: str | None, note: str, scenario: str = "clean",
               effective: str | None = None) -> dict[str, Any]:
    prefix = f"EX-27-{seq:04d}" if set_name == "production" else f"EX-27-T{seq:03d}"
    global_seq = seq if set_name == "production" else seq + 36
    name = APPLICANT_NAMES[global_seq - 1]
    applicant_id = f"A-{seq:04d}" if set_name == "production" else f"A-T{seq:03d}"
    dob = default_dob(global_seq)
    medicaid = f"RV-{3000 + global_seq * 137:04d}-{1000 + (global_seq * 229) % 9000:04d}"
    if set_name == "production" and seq == 1:
        dob = date(1979, 3, 14)
        medicaid = "RV-4471-2290"
    if scenario == "age_66":
        dob = date(1960, 11, 15)
    submitted = date(2026, 11, 10) + timedelta(days=(seq * 7 + (3 if set_name == "production" else 14)) % 31)
    return {
        "caseId": prefix,
        "set": set_name,
        "applicant": {
            "applicantId": applicant_id,
            "fullName": name,
            "dob": iso(dob),
            "medicaidId": medicaid,
            "county": "Cedar" if set_name == "production" and seq == 1 else COUNTIES[(global_seq * 3) % 8],
        },
        "requestedCategory": category,
        "effectiveMonth": effective or ("2027-01" if seq % 2 else "2027-02"),
        "submittedDate": iso(submitted),
        "documents": [],
        "groundTruth": {},
        "expected": {"outcome": expected, "plantedIssue": planted, "teachingNote": note},
        "_scenario": scenario,
        "_sequence": global_seq,
    }


def production_specs() -> list[dict[str, Any]]:
    clean_categories = [
        "caregiver_child", "medically_frail", "veteran_total_disability", "pregnancy_postpartum",
        "tribal_member", "treatment_program", "inpatient_hardship", "treatment_program",
        "caregiver_child", "medically_frail", "veteran_total_disability", "tribal_member",
        "pregnancy_postpartum", "inpatient_hardship", "inpatient_hardship", "treatment_program",
        "caregiver_child", "medically_frail", "veteran_total_disability", "tribal_member",
        "pregnancy_postpartum", "veteran_total_disability", "inpatient_hardship",
    ]
    warmups = {
        1: "Lab 1 warm-up (recommended): clean caregiver approval with a matching birth certificate.",
        2: "Lab 1 warm-up (recommended): clean medically-frail approval with a current signed certification.",
        3: "Lab 1 warm-up (recommended): clean veteran approval with a 100% combined rating.",
    }
    cases = [
        case_shell("production", i, category, "approve", None,
                   warmups.get(i, f"Clean {category.replace('_', '-')} approval."))
        for i, category in enumerate(clean_categories, 1)
    ]
    specials = [
        ("medically_frail", "request_info", "expired_physician_cert", "expired_physician", "Certification is more than 90 days before submission; request a current one."),
        ("caregiver_child", "request_info", "unsigned_request_form", "unsigned_form", "The evidence qualifies, but the applicant request form is unsigned."),
        ("medically_frail", "request_info", "unsigned_physician_cert", "unsigned_physician", "The physician certification lacks a signature."),
        ("medically_frail", "manual_review", "evidence_name_mismatch", "name_mismatch", "Evidence uses a different first name; identity needs manual review."),
        ("veteran_total_disability", "deny", "va_rating_below_total", "va_70", "A 70% rating without TDIU is not a total disability rating."),
        ("caregiver_child", "deny", "child_over_age_13", "child_15", "The child is 15 on the first day of the effective month."),
        ("tribal_member", "request_info", "missing_evidence_document", "missing_evidence", "The packet has no tribal enrollment evidence document."),
        ("pregnancy_postpartum", "request_info", "passed_due_date_without_delivery", "pregnancy_passed", "The due date passed before submission and no actual delivery date is supplied."),
        ("pregnancy_postpartum", "deny", "postpartum_period_ended", "postpartum_expired", "Delivery was December 1, 2025; the 12-month postpartum period ended December 31, 2026, before the February 2027 effective month."),
        ("inpatient_hardship", "deny", "emergency_visit_not_admitted", "er_visit", "The emergency visit did not result in an inpatient admission."),
        ("treatment_program", "request_info", "treatment_letter_expired", "treatment_old", "The treatment letter is 75 days old, exceeding the 60-day limit."),
        ("tribal_member", "approve", "applicant_age_66", "age_66", "Applicant is 66, outside the applicable 19–64 age range; approve even though an exemption is unnecessary.", "2027-01"),
        ("medically_frail", "manual_review", "form_category_disagrees", "form_category_mismatch", "The form checks tribal_member while the case was filed as medically_frail."),
    ]
    for seq, item in enumerate(specials, 24):
        category, outcome, planted, scenario, note, *effective = item
        cases.append(case_shell("production", seq, category, outcome, planted, note, scenario,
                                effective[0] if effective else None))
    return cases


def training_specs() -> list[dict[str, Any]]:
    specs = [
        ("caregiver_child", "approve", "child_turns_14_during_exemption", "child_turns_14", "Child turns 14 on March 15, 2027; approve with exemption ending February 28, before the six-month cap.", "2027-01"),
        ("veteran_total_disability", "approve", "va_80_with_tdiu", "va_tdiu", "An 80% combined rating qualifies because the letter explicitly confirms payment at 100% due to TDIU.", None),
        ("medically_frail", "approve", "evidence_name_reversed_order", "reversed_name", "Evidence uses 'Last, First M.' order; first/last normalization still matches the applicant.", None),
        ("tribal_member", "approve", "extra_pay_stub_distractor", "distractor", "The extra other/pay-stub document must not distract from valid tribal enrollment evidence.", None),
        ("medically_frail", "manual_review", "dob_conflicts_with_applicant_record", "conflicting_dob", "Form and evidence agree with each other but their DOB differs by one day from the applicant record; manual review.", None),
        ("pregnancy_postpartum", "approve", "postpartum_eleven_months", "postpartum_11mo", "Delivery was exactly 11 calendar months before the effective month; postpartum ends March 31, 2027, before the cap.", "2027-02"),
        ("inpatient_hardship", "approve", "inpatient_discharge_on_effective_first_day", "inpatient_discharge_boundary", "Inpatient stay December 28, 2026 through January 1, 2027; discharge exactly on the effective month's first day overlaps January by one day, so approve through January 31.", "2027-01"),
        ("inpatient_hardship", "approve", "inpatient_stay_spans_month_boundary", "inpatient_spanning", "An inpatient stay from December 28 through January 3 overlaps the January effective month; later discharge evidence is in the packet.", "2027-01"),
        ("tribal_member", "manual_review", "married_name_mismatch", "married_name", "Evidence shows a prior surname; first name alone is insufficient for the first-and-last identity check.", None),
        ("tribal_member", "approve", "low_quality_scanned_evidence", "clean", "Low-quality scanned enrollment evidence is nevertheless legible and complete; expected ground truth remains an approval.", None),
        ("medically_frail", "approve", "two_certifications_current_first", "two_evidence", "Two physician certifications are present. Documents order is intentional: current D2/file 02 precedes expired D3/file 03; rules.ts evaluates the FIRST physician certification, so the outcome is deterministically approve.", None),
        ("treatment_program", "deny", "treatment_program_discharged", "treatment_discharged", "A current letter explicitly says the participant was discharged and is no longer enrolled.", None),
    ]
    return [
        case_shell("training", i, spec[0], spec[1], spec[2], spec[4], spec[3], spec[5])
        for i, spec in enumerate(specs, 1)
    ]


def attach_documents(case: dict[str, Any]) -> None:
    scenario = case["_scenario"]
    seq = case["_sequence"]
    docs: list[DocSpec] = []
    form_name = case["applicant"]["fullName"]
    form_dob = d(case["applicant"]["dob"])
    if scenario == "conflicting_dob":
        form_dob = form_dob + timedelta(days=1)
    checked = "tribal_member" if scenario == "form_category_mismatch" else None
    docs.append(request_form(case, signed=scenario != "unsigned_form", checked=checked,
                             person_name=form_name, person_dob=form_dob))
    evidence_variant = scenario
    if scenario in {"unsigned_form", "form_category_mismatch", "distractor", "low_quality_scan"}:
        evidence_variant = "clean"
    if scenario != "missing_evidence":
        scanned = ((case["set"] == "production" and seq in {4, 12, 20}) or
                   (case["set"] == "training" and seq - 36 in {3, 7, 10}))
        docs.append(evidence_doc(case, evidence_variant, scanned=scanned,
                                 low_quality=case["set"] == "training" and seq - 36 == 10))
    if scenario == "distractor":
        docs.append(pay_stub(case))
    if scenario == "two_evidence":
        docs.append(evidence_doc(case, "expired_second"))

    for index, doc in enumerate(docs, 1):
        extension = "png" if doc.scanned else "pdf"
        file_name = f"{index:02d}_{doc.doc_type}.{extension}"
        document_id = f"{case['caseId']}-D{index}"
        case["documents"].append({
            "documentId": document_id,
            "fileName": file_name,
            "relPath": f"{case['set']}/{case['caseId']}/{file_name}",
            "docType": doc.doc_type,
        })
        case["groundTruth"][document_id] = doc.ground_truth
        destination = PACKETS / case["set"] / case["caseId"] / file_name
        destination.parent.mkdir(parents=True, exist_ok=True)
        if doc.scanned:
            render_scan(doc, destination)
        else:
            render_pdf(doc, destination)


BOX_MARGIN = 54.0
BOX_GUTTER = 14.0
BOX_VERTICAL_GAP = 14.0
BOX_FULL_WIDTH = PAGE_W - 2 * BOX_MARGIN
BOX_COLUMN_WIDTH = (BOX_FULL_WIDTH - BOX_GUTTER) / 2


def is_wide(line: VisualLine) -> bool:
    return line.wide or line.kind in {"checkbox_group", "note"}


def visual_label(line: VisualLine) -> str:
    if line.kind == "signature":
        return "Signature"
    if line.kind == "note":
        return "Note"
    return line.label


def visual_value(line: VisualLine) -> str:
    if line.kind == "signature":
        return line.text if line.text else "________________"
    return line.text if line.kind in {"checkbox_group", "note"} else line.value


def wrap_value(text: str, width: float, font_name: str, font_size: float) -> list[str]:
    """Wrap by the same Helvetica metrics in PDF and scan layouts."""
    rows: list[str] = []
    for paragraph in text.splitlines() or [""]:
        if not paragraph:
            rows.append("")
            continue
        current = ""
        for word in paragraph.split():
            candidate = f"{current} {word}".strip()
            if current and pdfmetrics.stringWidth(candidate, font_name, font_size) > width:
                rows.append(current)
                current = word
            else:
                current = candidate
        rows.append(current)
    return rows or [""]


def make_box(line: VisualLine, x: float, top: float, width: float) -> BoxPlacement:
    if line.kind == "checkbox_group":
        values = visual_value(line).splitlines()
        height = 44 + (len(values) - 1) * 18
    else:
        font_name = "Helvetica-Oblique" if line.kind == "note" else "Helvetica"
        font_size = 9 if line.kind == "note" else 10
        values = wrap_value(visual_value(line), width - 16, font_name, font_size)
        height = 48 if line.kind == "signature" else 44
        height += (len(values) - 1) * (16 if line.kind == "signature" else 13)
    return BoxPlacement(line, x, top, width, height, values)


def layout_boxes(doc: DocSpec) -> list[BoxPlacement]:
    """Place independent field boxes in two columns, with full-width blocks as needed."""
    boxes: list[BoxPlacement] = []
    top = 666.0
    index = 0
    while index < len(doc.lines):
        line = doc.lines[index]
        if is_wide(line):
            box = make_box(line, BOX_MARGIN, top, BOX_FULL_WIDTH)
            boxes.append(box)
            top -= box.height + BOX_VERTICAL_GAP
            index += 1
            continue
        first = make_box(line, BOX_MARGIN, top, BOX_COLUMN_WIDTH)
        boxes.append(first)
        row_height = first.height
        if index + 1 < len(doc.lines) and not is_wide(doc.lines[index + 1]):
            second = make_box(doc.lines[index + 1], BOX_MARGIN + BOX_COLUMN_WIDTH + BOX_GUTTER, top, BOX_COLUMN_WIDTH)
            boxes.append(second)
            row_height = max(row_height, second.height)
            index += 2
        else:
            index += 1
        top -= row_height + BOX_VERTICAL_GAP
    if any(box.top - box.height < 55 for box in boxes):
        raise ValueError(f"Box layout overflows one page for {doc.title}")
    return boxes


def render_pdf(doc: DocSpec, destination: Path) -> None:
    c = canvas.Canvas(str(destination), pagesize=letter, invariant=1, pageCompression=1)
    c.setTitle(doc.title)
    c.setAuthor("Synthetic Workshop Packet Generator")
    c.setCreator("Deterministic ReportLab generator")
    c.setSubject("Synthetic training document; not a real record")
    c.setFont("Helvetica-Bold", 14)
    c.drawString(54, 750, doc.header)
    c.setFont("Helvetica-Oblique", 8.5)
    c.drawString(54, 731, doc.subheader)
    c.setStrokeColorRGB(0.25, 0.35, 0.45)
    c.line(54, 716, PAGE_W - 54, 716)
    c.setFont("Helvetica-Bold", 12.5)
    c.drawString(54, 690, doc.title)
    for box in layout_boxes(doc):
        line = box.line
        c.setFillColorRGB(0.985, 0.988, 0.992)
        c.setStrokeColorRGB(0.58, 0.63, 0.68)
        c.setLineWidth(0.65)
        c.rect(box.x, box.top - box.height, box.width, box.height, stroke=1, fill=1)
        c.setFillColorRGB(0.25, 0.29, 0.33)
        c.setFont("Helvetica-Bold", 6.5)
        c.drawString(box.x + 8, box.top - 11, visual_label(line).upper())
        c.setFillColorRGB(0.06, 0.07, 0.08)
        if line.kind == "signature":
            c.setFont("Helvetica-Oblique", 16)
        elif line.kind == "note":
            c.setFont("Helvetica-Oblique", 9)
        else:
            c.setFont("Helvetica", 10)
        line_height = 18 if line.kind == "checkbox_group" else 16 if line.kind == "signature" else 13
        for row, value in enumerate(box.value_lines):
            c.drawString(box.x + 8, box.top - 28 - row * line_height, value)
    c.setFont("Helvetica-Bold", 8)
    c.setFillColorRGB(0.35, 0.08, 0.08)
    c.drawCentredString(PAGE_W / 2, 25, FOOTER)
    c.showPage()
    c.save()


def scan_fonts() -> dict[str, ImageFont.ImageFont | ImageFont.FreeTypeFont]:
    base = Path("/usr/share/fonts/truetype/dejavu")
    paths = {
        "regular": base / "DejaVuSans.ttf",
        "bold": base / "DejaVuSans-Bold.ttf",
        "oblique": base / "DejaVuSans-Oblique.ttf",
    }

    def load(name: str, points: float) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
        try:
            return ImageFont.truetype(str(paths[name]), round(points * SCAN_W / PAGE_W))
        except OSError:
            return ImageFont.load_default()

    return {
        "regular": load("regular", 10), "bold": load("bold", 10),
        "oblique": load("oblique", 16), "header": load("bold", 14),
        "subheader": load("oblique", 8.5), "title": load("bold", 12.5),
        "note": load("oblique", 9), "footer": load("bold", 8),
        "box_label": load("bold", 6.5),
    }


def render_scan(doc: DocSpec, destination: Path) -> None:
    scale = SCAN_W / PAGE_W
    image = Image.new("RGB", (SCAN_W, SCAN_H), "white")
    draw = ImageDraw.Draw(image)
    fonts = scan_fonts()
    ink = (70, 70, 70) if doc.low_quality else (20, 20, 20)

    def text(x: float, baseline: float, value: str, font: Any, size: float = 10,
             fill: tuple[int, int, int] = ink) -> None:
        draw.text((x * scale, (PAGE_H - baseline - size) * scale), value,
                  font=font, fill=fill)

    text(54, 750, doc.header, fonts["header"], 14)
    text(54, 731, doc.subheader, fonts["subheader"], 8.5)
    draw.line((54 * scale, (PAGE_H - 716) * scale, (PAGE_W - 54) * scale, (PAGE_H - 716) * scale),
              fill=(65, 90, 110), width=2)
    text(54, 690, doc.title, fonts["title"], 12.5)
    for box in layout_boxes(doc):
        line = box.line
        draw.rectangle(
            (box.x * scale, (PAGE_H - box.top) * scale,
             (box.x + box.width) * scale, (PAGE_H - box.top + box.height) * scale),
            fill=(251, 252, 253), outline=(148, 160, 173), width=2,
        )
        text(box.x + 8, box.top - 11, visual_label(line).upper(), fonts["box_label"], 6.5, (65, 73, 84))
        font = fonts["oblique"] if line.kind == "signature" else fonts["note"] if line.kind == "note" else fonts["regular"]
        size = 16 if line.kind == "signature" else 9 if line.kind == "note" else 10
        line_height = 18 if line.kind == "checkbox_group" else 16 if line.kind == "signature" else 13
        for row, value in enumerate(box.value_lines):
            text(box.x + 8, box.top - 28 - row * line_height, value, font, size)
    footer_font = fonts["footer"]
    footer_box = draw.textbbox((0, 0), FOOTER, font=footer_font)
    footer_width = footer_box[2] - footer_box[0]
    text((PAGE_W - footer_width / scale) / 2, 25, FOOTER, footer_font, 8, (90, 25, 25))

    image = image.rotate(doc.rotation if not doc.low_quality else 1.45,
                         resample=Image.Resampling.BICUBIC, expand=False, fillcolor="white")
    noise_seed = SEED_VALUE * 1000 + sum((index + 1) * ord(char) for index, char in enumerate(str(destination)))
    noise_rng = random.Random(noise_seed)
    small_noise = Image.frombytes("L", (SCAN_W // 4, SCAN_H // 4), noise_rng.randbytes((SCAN_W // 4) * (SCAN_H // 4)))
    noise = small_noise.resize((SCAN_W, SCAN_H), Image.Resampling.BILINEAR).convert("RGB")
    image = Image.blend(image, noise, 0.065 if doc.low_quality else 0.024)
    image = image.filter(ImageFilter.GaussianBlur(radius=1.05 if doc.low_quality else 0.48))
    image.save(destination, format="PNG", optimize=True)


def generate_history() -> list[dict[str, Any]]:
    rng = random.Random(SEED_VALUE + 100)
    count = 240
    decisions = ["approve"] * 185 + ["request_info"] * 36 + ["deny"] * 19
    rng.shuffle(decisions)
    low_confidence = [i for i in range(count) if i % 10 < 3]
    high_confidence = [i for i in range(count) if i % 10 >= 3]
    override_indices = set(rng.sample(low_confidence, 20) + rng.sample(high_confidence, 9))
    weekdays = []
    current = date(2026, 11, 2)
    while current <= date(2026, 12, 10):
        if current.weekday() < 5:
            weekdays.append(current)
        current += timedelta(days=1)
    categories = CATEGORIES
    category_weights = [32, 30, 8, 9, 6, 8, 7]
    county_weights = [16, 8, 24, 7, 10, 6, 11, 18]
    reason_codes = {
        "approve": ["EVIDENCE_VERIFIED", "IDENTITY_AND_DATES_CONFIRMED", "CATEGORY_CRITERIA_MET"],
        "deny": ["CATEGORY_CRITERIA_NOT_MET", "CHILD_OVER_13", "OUTSIDE_LOOKBACK", "NOT_INPATIENT"],
        "request_info": ["MISSING_SIGNATURE", "EVIDENCE_EXPIRED", "EVIDENCE_MISSING", "IDENTITY_NEEDS_VERIFICATION"],
    }
    rows = []
    for i in range(count):
        submitted_day = weekdays[i % len(weekdays)]
        submitted = datetime.combine(submitted_day, time(8 + rng.randrange(10), rng.randrange(60), rng.randrange(60)), timezone.utc)
        decided = submitted + timedelta(hours=12 + rng.random() * 228)
        decision = decisions[i]
        confidence = round(rng.uniform(0.56, 0.74) if i in low_confidence else rng.uniform(0.75, 0.99), 2)
        overrode = i in override_indices
        if overrode:
            ai_recommendation = rng.choice([x for x in ["approve", "deny", "request_info", "manual_review"] if x != decision])
        else:
            ai_recommendation = decision
        rows.append({
            "caseId": f"EX-26-H{i + 1:04d}",
            "category": rng.choices(categories, weights=category_weights, k=1)[0],
            "county": rng.choices(COUNTIES, weights=county_weights, k=1)[0],
            "applicantAge": rng.randint(19, 64),
            "submittedAt": submitted.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "decidedAt": decided.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "caseworker": CASEWORKERS[i % len(CASEWORKERS)],
            "aiRecommendation": ai_recommendation,
            "aiConfidence": confidence,
            "decision": decision,
            "reasonCode": rng.choice(reason_codes[decision]),
            "overrodeAi": overrode,
        })
    return rows


def main() -> None:
    if PACKETS.exists():
        shutil.rmtree(PACKETS)
    PACKETS.mkdir(parents=True)
    SEED.mkdir(parents=True, exist_ok=True)
    cases = production_specs() + training_specs()
    for case in cases:
        attach_documents(case)
        del case["_scenario"]
        del case["_sequence"]
    (SEED / "cases.json").write_text(json.dumps(cases, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    history = generate_history()
    (SEED / "history.json").write_text(json.dumps(history, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    scans = sum(doc["fileName"].endswith(".png") for case in cases for doc in case["documents"])
    size = sum(path.stat().st_size for path in PACKETS.rglob("*") if path.is_file())
    print(f"Generated {len(cases)} cases ({sum(len(c['documents']) for c in cases)} documents; {scans} scanned PNGs).")
    print(f"Generated {len(history)} historical decisions.")
    print(f"packets/ total: {size:,} bytes ({size / 1024 / 1024:.2f} MiB).")


if __name__ == "__main__":
    main()
