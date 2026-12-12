/**
 * Exemption rules — the "built-in" policy logic of the caseworker workbench.
 *
 * Input: the case (applicant + requested category + effective month) and the
 * fields ai_extract pulled from each uploaded document.
 * Output: a recommendation with an explainable checklist. The AI recommends;
 * the caseworker decides. Denials always require a human decision.
 *
 * TEACHING SIMPLIFICATION of H.R. 1 §71119 (SSA §1902(xx)) — not legal guidance.
 */
import { CATEGORY_INFO, type DocType, type ExemptionCategory } from './catalog';
import { addDays, addMonths, ageOn, daysBetween, endOfMonth, minDate, monthStart, parseIso, toIso } from './dates';
import type { Extraction, ExtractionFieldName } from './extraction';

export const RULE_CONSTANTS = {
  /** Extracted values below this confidence send the case to manual review. */
  minConfidence: 0.7,
  /** Physician certifications must be signed within this many days of the request. */
  physicianCertMaxAgeDays: 90,
  /** Treatment program letters must be dated within this many days of the request. */
  treatmentLetterMaxAgeDays: 60,
  /** Exemptions last until the next 6-month redetermination (H.R. 1 §71107, SSA §1902(e)(14)(L)). */
  maxExemptionMonths: 6,
  /** Postpartum coverage period modeled as 12 months after delivery (SSA §1902(e)(16)). */
  postpartumMonths: 12,
  /** Age limits for an "applicable individual" (SSA §1902(xx)(9)(A)(i)(II)(bb)). */
  minApplicableAge: 19,
  maxApplicableAgeExclusive: 65,
} as const;

export interface CaseDocument {
  documentId: string;
  fileName: string;
  fields: Extraction;
}

export interface CaseFacts {
  caseId: string;
  applicant: { fullName: string; dob: string; medicaidId: string };
  requestedCategory: ExemptionCategory;
  /** First month the community engagement requirement applies to this request, 'YYYY-MM'. */
  effectiveMonth: string;
  /** Date the request was submitted, 'YYYY-MM-DD'. */
  submittedDate: string;
  documents: CaseDocument[];
}

export type CheckStatus = 'pass' | 'fail' | 'missing' | 'review';
export type Outcome = 'approve' | 'deny' | 'request_info' | 'manual_review';

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  documentId?: string;
  fields?: ExtractionFieldName[];
}

export interface Recommendation {
  outcome: Outcome;
  category: ExemptionCategory;
  citation: string;
  summary: string;
  checks: Check[];
  exemptionStart: string | null;
  exemptionEnd: string | null;
}

export const OUTCOME_LABELS: Record<Outcome, string> = {
  approve: 'Approve exemption',
  deny: 'Deny exemption',
  request_info: 'Request more information',
  manual_review: 'Needs caseworker review',
};

// ---------------------------------------------------------------------------

export function normalizeName(name: string): { first: string; last: string } | null {
  let n = name.trim();
  if (!n) return null;
  if (n.includes(',')) {
    const [last, rest] = n.split(',', 2);
    n = `${rest} ${last}`;
  }
  const tokens = n
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !['jr', 'sr', 'ii', 'iii', 'iv', 'mr', 'mrs', 'ms', 'dr'].includes(t));
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  if (first === undefined || last === undefined) return null;
  return { first, last };
}

/** First + last name match, ignoring middle names/initials, case, accents, punctuation and "Last, First" order. */
export function namesMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = normalizeName(a);
  const y = normalizeName(b);
  return !!x && !!y && x.first === y.first && x.last === y.last;
}

function val(doc: CaseDocument | undefined, f: ExtractionFieldName): string | number | boolean | null {
  return doc?.fields[f]?.value ?? null;
}
function str(doc: CaseDocument | undefined, f: ExtractionFieldName): string | null {
  const v = val(doc, f);
  return typeof v === 'string' ? v : null;
}
function num(doc: CaseDocument | undefined, f: ExtractionFieldName): number | null {
  const v = val(doc, f);
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}
function bool(doc: CaseDocument | undefined, f: ExtractionFieldName): boolean | null {
  const v = val(doc, f);
  return typeof v === 'boolean' ? v : null;
}

function lowConfidence(doc: CaseDocument, fields: ExtractionFieldName[]): ExtractionFieldName[] {
  return fields.filter((f) => {
    const c = doc.fields[f]?.confidence;
    return doc.fields[f]?.value != null && c != null && c < RULE_CONSTANTS.minConfidence;
  });
}

function findDoc(facts: CaseFacts, type: DocType): CaseDocument | undefined {
  return facts.documents.find((d) => d.fields.doc_type?.value === type);
}

const fmt = (d: Date) => toIso(d);

// ---------------------------------------------------------------------------

export function evaluateCase(facts: CaseFacts): Recommendation {
  const info = CATEGORY_INFO[facts.requestedCategory];
  const checks: Check[] = [];
  const E = monthStart(facts.effectiveMonth);
  const S = parseIso(facts.submittedDate) ?? E;
  const capEnd = endOfMonth(addMonths(E, RULE_CONSTANTS.maxExemptionMonths - 1));
  let exemptionEnd: Date | null = null;

  // 1. Is the applicant an "applicable individual" by age?
  const dob = parseIso(facts.applicant.dob);
  if (dob) {
    const age = ageOn(dob, E);
    if (age < RULE_CONSTANTS.minApplicableAge || age >= RULE_CONSTANTS.maxApplicableAgeExclusive) {
      checks.push({
        id: 'age_applicability',
        label: 'Applicant age 19–64',
        status: 'pass',
        detail: `Applicant is ${age} on ${fmt(E)} — outside 19–64, so not an applicable individual (SSA §1902(xx)(9)(A)(i)(II)(bb), (xx)(3)(A)(i)(II)(aa)). Requirement does not apply.`,
      });
      return finish(facts, checks, 'approve', fmt(E), fmt(capEnd), 'Applicant is outside the 19–64 age range; the requirement does not apply.');
    }
    checks.push({ id: 'age_applicability', label: 'Applicant age 19–64', status: 'pass', detail: `Applicant is ${age} on ${fmt(E)}.` });
  }

  // 2. Request form
  const form = findDoc(facts, 'exemption_request_form');
  if (!form) {
    checks.push({ id: 'form_present', label: 'Exemption request form', status: 'missing', detail: 'No exemption request form was found in the packet.' });
  } else {
    checks.push({ id: 'form_present', label: 'Exemption request form', status: 'pass', detail: form.fileName, documentId: form.documentId });
    const low = lowConfidence(form, ['signature_present', 'person_name', 'requested_exemption']);
    if (low.length) {
      checks.push({
        id: 'form_confidence',
        label: 'Request form extraction confidence',
        status: 'review',
        detail: `Low AI confidence on: ${low.join(', ')}. Verify against the document image.`,
        documentId: form.documentId,
        fields: low,
      });
    }
    const signed = bool(form, 'signature_present');
    checks.push({
      id: 'form_signed',
      label: 'Request form signed',
      status: signed === true ? 'pass' : 'missing',
      detail: signed === true ? 'Applicant signature found.' : 'Applicant signature not found on the request form.',
      documentId: form.documentId,
      fields: ['signature_present'],
    });
    const nameOk = namesMatch(val(form, 'person_name'), facts.applicant.fullName);
    checks.push({
      id: 'form_identity',
      label: 'Form matches applicant',
      status: nameOk ? 'pass' : 'review',
      detail: nameOk
        ? `Name on form matches ${facts.applicant.fullName}.`
        : `Name on form ("${str(form, 'person_name') ?? '—'}") does not match ${facts.applicant.fullName}.`,
      documentId: form.documentId,
      fields: ['person_name'],
    });
    const requested = str(form, 'requested_exemption');
    if (requested && requested !== 'none' && requested !== facts.requestedCategory) {
      checks.push({
        id: 'form_category',
        label: 'Requested category',
        status: 'review',
        detail: `Form requests "${requested}" but the case was filed as "${facts.requestedCategory}".`,
        documentId: form.documentId,
        fields: ['requested_exemption'],
      });
    }
  }

  // 3. Evidence document
  const ev = findDoc(facts, info.evidenceDocType);
  if (!ev) {
    checks.push({
      id: 'evidence_present',
      label: 'Supporting evidence',
      status: 'missing',
      detail: `Expected: ${info.evidenceDescription}. None found in the packet.`,
    });
  } else {
    checks.push({ id: 'evidence_present', label: 'Supporting evidence', status: 'pass', detail: ev.fileName, documentId: ev.documentId });
    exemptionEnd = categoryChecks(facts, ev, checks, E, S, capEnd);
    // Only fields the checks for this evidence actually relied on (e.g. a birth certificate's
    // signature isn't used by the caregiver rule, so its confidence doesn't matter).
    const used = new Set<ExtractionFieldName>(decisiveFields(facts.requestedCategory));
    for (const c of checks) if (c.documentId === ev.documentId) for (const f of c.fields ?? []) used.add(f);
    const low = lowConfidence(ev, [...used]);
    if (low.length) {
      checks.push({
        id: 'confidence',
        label: 'Extraction confidence',
        status: 'review',
        detail: `Low AI confidence on: ${low.join(', ')}. Verify against the document image.`,
        documentId: ev.documentId,
        fields: low,
      });
    }
  }

  return finish(facts, checks, decide(checks), exemptionEnd ? fmt(E) : null, exemptionEnd ? fmt(exemptionEnd) : null);
}

function decisiveFields(c: ExemptionCategory): ExtractionFieldName[] {
  switch (c) {
    case 'caregiver_child':
      return ['parent_names'];
    case 'medically_frail':
      return ['condition_category', 'expected_duration_months'];
    case 'veteran_total_disability':
      return ['combined_rating_percent', 'individual_unemployability'];
    case 'pregnancy_postpartum':
      return ['expected_delivery_date', 'delivery_date'];
    case 'tribal_member':
      return ['enrollment_number'];
    case 'inpatient_hardship':
      return ['admission_date', 'discharge_date', 'inpatient_stay'];
    case 'treatment_program':
      return ['currently_enrolled', 'program_admission_date'];
  }
}

function identityCheck(facts: CaseFacts, ev: CaseDocument, checks: Check[]) {
  const name = str(ev, 'person_name');
  const ok = namesMatch(name, facts.applicant.fullName);
  checks.push({
    id: 'evidence_identity',
    label: 'Evidence names the applicant',
    status: ok ? 'pass' : 'review',
    detail: ok ? `Document names ${name}.` : `Document names "${name ?? '—'}", not ${facts.applicant.fullName}. Confirm identity (name change?) or request corrected evidence.`,
    documentId: ev.documentId,
    fields: ['person_name'],
  });
  const evDob = str(ev, 'person_dob');
  if (evDob && evDob !== facts.applicant.dob) {
    checks.push({
      id: 'evidence_dob',
      label: 'Date of birth matches',
      status: 'review',
      detail: `Document date of birth ${evDob} does not match applicant record ${facts.applicant.dob}.`,
      documentId: ev.documentId,
      fields: ['person_dob'],
    });
  }
}

function signatureCheck(ev: CaseDocument, checks: Check[], what: string) {
  const signed = bool(ev, 'signature_present') === true;
  checks.push({
    id: 'evidence_signed',
    label: `${what} signed`,
    status: signed ? 'pass' : 'missing',
    detail: signed ? 'Signature found.' : `No signature found on the ${what.toLowerCase()}. Request a signed copy.`,
    documentId: ev.documentId,
    fields: ['signature_present'],
  });
}

/** Category-specific criteria. Returns the exemption end date when criteria pass. */
function categoryChecks(facts: CaseFacts, ev: CaseDocument, checks: Check[], E: Date, S: Date, capEnd: Date): Date | null {
  const id = ev.documentId;
  const push = (c: Omit<Check, 'documentId'>) => checks.push({ ...c, documentId: id });

  switch (facts.requestedCategory) {
    case 'caregiver_child': {
      const parents = str(ev, 'parent_names') ?? '';
      const isParent = parents.split(/;|\band\b|&/i).some((p) => namesMatch(p, facts.applicant.fullName));
      push({
        id: 'caregiver_parent',
        label: 'Applicant is a listed parent',
        status: isParent ? 'pass' : 'review',
        detail: isParent ? `Parents listed: ${parents}.` : `Parents listed ("${parents || '—'}") do not include ${facts.applicant.fullName}. Caretaker relatives may qualify — verify.`,
        fields: ['parent_names'],
      });
      const childDob = parseIso(val(ev, 'person_dob'));
      if (!childDob) {
        push({ id: 'child_age', label: 'Child is 13 or under', status: 'missing', detail: "Child's date of birth not found.", fields: ['person_dob'] });
        return null;
      }
      const age = ageOn(childDob, E);
      if (age > 13) {
        push({ id: 'child_age', label: 'Child is 13 or under', status: 'fail', detail: `Child is ${age} on ${toIso(E)} (born ${toIso(childDob)}).`, fields: ['person_dob'] });
        return null;
      }
      const turns14 = addMonths(childDob, 14 * 12);
      const lastMonth = endOfMonth(addMonths(turns14, -1));
      const end = minDate(lastMonth, capEnd);
      push({
        id: 'child_age',
        label: 'Child is 13 or under',
        status: 'pass',
        detail: `Child is ${age} on ${toIso(E)}; turns 14 on ${toIso(turns14)}.${end < capEnd ? ` Exemption ends ${toIso(end)}, before the next redetermination.` : ''}`,
        fields: ['person_dob'],
      });
      return end;
    }

    case 'medically_frail': {
      identityCheck(facts, ev, checks);
      signatureCheck(ev, checks, 'Physician certification');
      const cond = str(ev, 'condition_category');
      push({
        id: 'frail_condition',
        label: 'Qualifying condition certified',
        status: cond && cond !== 'none' ? 'pass' : 'fail',
        detail: cond && cond !== 'none' ? `Certified condition: ${cond.replace(/_/g, ' ')}.` : 'No qualifying condition category is certified.',
        fields: ['condition_category'],
      });
      const signedOn = parseIso(val(ev, 'document_date'));
      if (!signedOn) {
        push({ id: 'cert_date', label: 'Certification is current', status: 'missing', detail: 'Certification date not found.', fields: ['document_date'] });
      } else {
        const ageDays = daysBetween(signedOn, S);
        const ok = ageDays >= 0 && ageDays <= RULE_CONSTANTS.physicianCertMaxAgeDays;
        push({
          id: 'cert_date',
          label: 'Certification is current',
          status: ok ? 'pass' : 'missing',
          detail: ok
            ? `Signed ${toIso(signedOn)}, ${ageDays} days before the request.`
            : `Signed ${toIso(signedOn)} — ${ageDays} days before the request (limit ${RULE_CONSTANTS.physicianCertMaxAgeDays}). Request a current certification.`,
          fields: ['document_date'],
        });
      }
      const months = num(ev, 'expected_duration_months');
      return months && months > 0 ? minDate(endOfMonth(addMonths(E, months - 1)), capEnd) : capEnd;
    }

    case 'veteran_total_disability': {
      identityCheck(facts, ev, checks);
      const rating = num(ev, 'combined_rating_percent');
      const tdiu = bool(ev, 'individual_unemployability') === true;
      const ok = rating === 100 || tdiu;
      push({
        id: 'va_total',
        label: 'Disability rated as total',
        status: ok ? 'pass' : rating == null && !tdiu ? 'missing' : 'fail',
        detail: ok
          ? rating === 100
            ? 'Combined rating 100%.'
            : `Combined rating ${rating ?? '—'}% with individual unemployability (paid at the 100% rate).`
          : rating == null
            ? 'Disability rating not found on the letter.'
            : `Combined rating ${rating}% without individual unemployability is not a total rating.`,
        fields: ['combined_rating_percent', 'individual_unemployability'],
      });
      return ok ? capEnd : null;
    }

    case 'pregnancy_postpartum': {
      identityCheck(facts, ev, checks);
      signatureCheck(ev, checks, 'Pregnancy verification');
      const delivered = parseIso(val(ev, 'delivery_date'));
      const edd = parseIso(val(ev, 'expected_delivery_date'));
      const anchor = delivered ?? edd;
      if (!anchor) {
        push({ id: 'pregnancy_dates', label: 'Pregnancy or postpartum period', status: 'missing', detail: 'No due date or delivery date found.', fields: ['expected_delivery_date', 'delivery_date'] });
        return null;
      }
      if (!delivered && edd && edd < S) {
        push({
          id: 'pregnancy_dates',
          label: 'Pregnancy or postpartum period',
          status: 'missing',
          detail: `Due date ${toIso(edd)} has passed and no delivery date is given. Request updated verification.`,
          fields: ['expected_delivery_date', 'delivery_date'],
        });
        return null;
      }
      const ppEnd = endOfMonth(addMonths(anchor, RULE_CONSTANTS.postpartumMonths));
      if (ppEnd < E) {
        push({
          id: 'pregnancy_dates',
          label: 'Pregnancy or postpartum period',
          status: 'fail',
          detail: `Postpartum period ended ${toIso(ppEnd)}, before ${toIso(E)}.`,
          fields: ['delivery_date'],
        });
        return null;
      }
      push({
        id: 'pregnancy_dates',
        label: 'Pregnancy or postpartum period',
        status: 'pass',
        detail: delivered
          ? `Delivered ${toIso(delivered)}; postpartum through ${toIso(ppEnd)}.`
          : `Due ${toIso(anchor)}; pregnant/postpartum through ${toIso(ppEnd)}.`,
        fields: delivered ? ['delivery_date'] : ['expected_delivery_date'],
      });
      return minDate(ppEnd, capEnd);
    }

    case 'tribal_member': {
      identityCheck(facts, ev, checks);
      const num = str(ev, 'enrollment_number');
      push({
        id: 'tribal_enrollment',
        label: 'Enrollment number present',
        status: num ? 'pass' : 'missing',
        detail: num ? `Enrollment number ${num} (${str(ev, 'issuer_name') ?? 'tribe not stated'}).` : 'No enrollment number found. Request a tribal enrollment verification.',
        fields: ['enrollment_number'],
      });
      return num ? capEnd : null;
    }

    case 'inpatient_hardship': {
      identityCheck(facts, ev, checks);
      const inpatient = bool(ev, 'inpatient_stay');
      if (inpatient == null) {
        push({ id: 'inpatient', label: 'Inpatient stay', status: 'review', detail: 'The document does not establish whether the stay was inpatient.', fields: ['inpatient_stay'] });
        return null;
      }
      if (inpatient === false) {
        push({ id: 'inpatient', label: 'Inpatient stay', status: 'fail', detail: 'Document describes outpatient or emergency-only care, not an inpatient stay.', fields: ['inpatient_stay'] });
        return null;
      }
      const adm = parseIso(val(ev, 'admission_date'));
      const dis = parseIso(val(ev, 'discharge_date'));
      if (!adm || !dis) {
        push({ id: 'inpatient', label: 'Inpatient stay overlaps the month', status: 'missing', detail: 'Admission or discharge date not found.', fields: ['admission_date', 'discharge_date'] });
        return null;
      }
      const monthEnd = endOfMonth(E);
      const overlaps = adm <= monthEnd && dis >= E;
      push({
        id: 'inpatient',
        label: 'Inpatient stay overlaps the month',
        status: overlaps ? 'pass' : 'fail',
        detail: overlaps
          ? `Inpatient ${toIso(adm)} – ${toIso(dis)} overlaps ${facts.effectiveMonth}.`
          : `Inpatient ${toIso(adm)} – ${toIso(dis)} does not overlap ${facts.effectiveMonth}.`,
        fields: ['admission_date', 'discharge_date'],
      });
      return overlaps ? minDate(endOfMonth(dis), capEnd) : null;
    }

    case 'treatment_program': {
      identityCheck(facts, ev, checks);
      const enrolled = bool(ev, 'currently_enrolled');
      push({
        id: 'treatment_enrolled',
        label: 'Currently enrolled in program',
        status: enrolled === true ? 'pass' : enrolled === false ? 'fail' : 'missing',
        detail: enrolled === true ? `Enrolled at ${str(ev, 'issuer_name') ?? 'program'}.` : enrolled === false ? 'Letter states the participant is no longer enrolled.' : 'Enrollment status not stated.',
        fields: ['currently_enrolled'],
      });
      const d = parseIso(val(ev, 'document_date'));
      const ageDays = d ? daysBetween(d, S) : null;
      const current = ageDays != null && ageDays >= 0 && ageDays <= RULE_CONSTANTS.treatmentLetterMaxAgeDays;
      push({
        id: 'treatment_letter_date',
        label: 'Letter is current',
        status: current ? 'pass' : 'missing',
        detail: d ? `Letter dated ${toIso(d)}${ageDays != null ? `, ${ageDays} days before the request` : ''} (limit ${RULE_CONSTANTS.treatmentLetterMaxAgeDays}).` : 'Letter date not found.',
        fields: ['document_date'],
      });
      return enrolled === true ? capEnd : null;
    }
  }
}

function decide(checks: Check[]): Outcome {
  if (checks.some((c) => c.status === 'missing')) return 'request_info';
  if (checks.some((c) => c.status === 'review')) return 'manual_review';
  if (checks.some((c) => c.status === 'fail')) return 'deny';
  return 'approve';
}

function finish(
  facts: CaseFacts,
  checks: Check[],
  outcome: Outcome,
  start: string | null,
  end: string | null,
  summaryOverride?: string,
): Recommendation {
  const info = CATEGORY_INFO[facts.requestedCategory];
  const problems = checks.filter((c) => c.status !== 'pass');
  const summary =
    summaryOverride ??
    (outcome === 'approve'
      ? `All checks passed for "${info.label}". Exempt ${start} through ${end}.`
      : problems.map((c) => c.detail).join(' '));
  return {
    outcome,
    category: facts.requestedCategory,
    citation: info.citation,
    summary,
    checks,
    exemptionStart: outcome === 'approve' ? start : null,
    exemptionEnd: outcome === 'approve' ? end : null,
  };
}

/** Convenience for UI: the date a request was filed plus N days (e.g. response due date). */
export function responseDueDate(submittedDate: string, days = 30): string {
  const d = parseIso(submittedDate);
  return d ? toIso(addDays(d, days)) : submittedDate;
}
