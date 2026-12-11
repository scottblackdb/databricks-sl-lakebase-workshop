# Instructor answer key

Expected rules-engine outcome per case, assuming a correct extraction. Generated from `server/seed/cases.json` (`tools/generate_packets.py`). **Do not share with students.**

## Production cases

| Case | Applicant | Category | Docs | Expected | Planted issue / note |
|---|---|---|---|---|---|
| EX-27-0001 | Maria L. Gonzalez | Caregiver of child ≤13 | 2 | **approve** | Lab 1 warm-up (recommended): clean caregiver approval with a matching birth certificate. |
| EX-27-0002 | James R. Okafor | Medically frail | 2 | **approve** | Lab 1 warm-up (recommended): clean medically-frail approval with a current signed certification. |
| EX-27-0003 | Elena M. Petrova | Veteran, total disability | 2 | **approve** | Lab 1 warm-up (recommended): clean veteran approval with a 100% combined rating. |
| EX-27-0004 | Darius J. Coleman | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0005 | Priya K. Nair | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0006 | Thomas E. Barrett | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0007 | Aisha N. Rahman | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0008 | Miguel A. Santos | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0009 | Nora B. Higgins | Caregiver of child ≤13 | 2 | **approve** | Clean caregiver-child approval. |
| EX-27-0010 | Daniel K. Foster | Medically frail | 2 | **approve** | Clean medically-frail approval. |
| EX-27-0011 | Leah S. Abram | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0012 | Owen P. Murphy | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0013 | Renee C. Dupont | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0014 | Malik T. Johnson | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0015 | Sofia R. Vega | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0016 | Henry W. Lind | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0017 | June A. Nakamura | Caregiver of child ≤13 | 2 | **approve** | Clean caregiver-child approval. |
| EX-27-0018 | Peter D. Nowak | Medically frail | 2 | **approve** | Clean medically-frail approval. |
| EX-27-0019 | Alma G. Ruiz | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0020 | Victor H. Chen | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0021 | Nadia F. Hassan | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0022 | Calvin J. Brooks | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0023 | Iris M. Dalton | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0024 | Andre L. Baptiste | Medically frail | 2 | **request_info** | expired_physician_cert — Certification is more than 90 days before submission; request a current one. |
| EX-27-0025 | Morgan E. Reed | Caregiver of child ≤13 | 2 | **request_info** | unsigned_request_form — The evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0026 | Tessa W. Kim | Medically frail | 2 | **request_info** | unsigned_physician_cert — The physician certification lacks a signature. |
| EX-27-0027 | Ruben D. Ortiz | Medically frail | 2 | **manual_review** | evidence_name_mismatch — Evidence uses a different first name; identity needs manual review. |
| EX-27-0028 | Clara J. Bennett | Veteran, total disability | 2 | **deny** | va_rating_below_total — A 70% rating without TDIU is not a total disability rating. |
| EX-27-0029 | Malcolm S. Price | Caregiver of child ≤13 | 2 | **deny** | child_over_age_13 — The child is 15 on the first day of the effective month. |
| EX-27-0030 | Anika R. Bose | AI/AN tribal member | 1 | **request_info** | missing_evidence_document — The packet has no tribal enrollment evidence document. |
| EX-27-0031 | Graham T. Wells | Pregnant/postpartum | 2 | **request_info** | passed_due_date_without_delivery — The due date passed before submission and no actual delivery date is supplied. |
| EX-27-0032 | Lena C. Marino | Pregnant/postpartum | 2 | **deny** | postpartum_period_ended — Delivery was December 1, 2025; the 12-month postpartum period ended December 31, 2026, before the February 2027 effective month. |
| EX-27-0033 | Hugo B. Torres | Inpatient hardship | 2 | **deny** | emergency_visit_not_admitted — The emergency visit did not result in an inpatient admission. |
| EX-27-0034 | Daphne K. West | Treatment program | 2 | **request_info** | treatment_letter_expired — The treatment letter is 75 days old, exceeding the 60-day limit. |
| EX-27-0035 | Simon A. Fletcher | AI/AN tribal member | 2 | **approve** | applicant_age_66 — Applicant is 66, outside the applicable 19–64 age range; approve even though an exemption is unnecessary. |
| EX-27-0036 | Ruth N. Delgado | Medically frail | 2 | **manual_review** | form_category_disagrees — The form checks tribal_member while the case was filed as medically_frail. |

## Training cases

| Case | Applicant | Category | Docs | Expected | Planted issue / note |
|---|---|---|---|---|---|
| EX-27-T001 | Ethan P. Mercer | Caregiver of child ≤13 | 2 | **approve** | child_turns_14_during_exemption — Child turns 14 on March 15, 2027; approve with exemption ending February 28, before the six-month cap. |
| EX-27-T002 | Amara J. Eze | Veteran, total disability | 2 | **approve** | va_80_with_tdiu — An 80% combined rating qualifies because the letter explicitly confirms payment at 100% due to TDIU. |
| EX-27-T003 | Lucas M. Hart | Medically frail | 2 | **approve** | evidence_name_reversed_order — Evidence uses 'Last, First M.' order; first/last normalization still matches the applicant. |
| EX-27-T004 | Beatrix C. Nolan | AI/AN tribal member | 3 | **approve** | extra_pay_stub_distractor — The extra other/pay-stub document must not distract from valid tribal enrollment evidence. |
| EX-27-T005 | Samir D. Ali | Medically frail | 2 | **manual_review** | dob_conflicts_with_applicant_record — Form and evidence agree with each other but their DOB differs by one day from the applicant record; manual review. |
| EX-27-T006 | Harriet L. Shaw | Pregnant/postpartum | 2 | **approve** | postpartum_eleven_months — Delivery was exactly 11 calendar months before the effective month; postpartum ends March 31, 2027, before the cap. |
| EX-27-T007 | Felix R. Moss | Inpatient hardship | 2 | **approve** | inpatient_discharge_on_effective_first_day — Inpatient stay December 28, 2026 through January 1, 2027; discharge exactly on the effective month's first day overlaps January by one day, so approve through January 31. |
| EX-27-T008 | Camille A. Roy | Inpatient hardship | 2 | **approve** | inpatient_stay_spans_month_boundary — An inpatient stay from December 28 through January 3 overlaps the January effective month; later discharge evidence is in the packet. |
| EX-27-T009 | Jonah T. Pierce | AI/AN tribal member | 2 | **manual_review** | married_name_mismatch — Evidence shows a prior surname; first name alone is insufficient for the first-and-last identity check. |
| EX-27-T010 | Bianca S. Luna | AI/AN tribal member | 2 | **approve** | low_quality_scanned_evidence — Low-quality scanned enrollment evidence is nevertheless legible and complete; expected ground truth remains an approval. |
| EX-27-T011 | Arthur N. Hayes | Medically frail | 3 | **approve** | two_certifications_current_first — Two physician certifications are present. Documents order is intentional: current D2/file 02 precedes expired D3/file 03; rules.ts evaluates the FIRST physician certification, so the outcome is deterministically approve. |
| EX-27-T012 | Willa K. Stone | Treatment program | 2 | **deny** | treatment_program_discharged — A current letter explicitly says the participant was discharged and is no longer enrolled. |

