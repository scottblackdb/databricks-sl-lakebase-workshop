/**
 * Domain catalog shared by the server, the React client, the packet generator
 * (via shared/domain/catalog.json export) and the tests.
 *
 * Statutory source: H.R. 1 (119th Congress), Public Law 119-21, §71119, which adds
 * subsection (xx) "Community Engagement Requirement for Applicable Individuals" to
 * Social Security Act §1902 (42 U.S.C. 1396a). Citations below are to SSA §1902(xx).
 *
 * TEACHING SIMPLIFICATION — NOT LEGAL GUIDANCE. Real implementations depend on
 * CMS regulations (interim final rule due June 1, 2026) and state options.
 */

export const STATUTE = {
  act: 'H.R. 1 (P.L. 119-21) §71119',
  amends: 'Social Security Act §1902(xx), 42 U.S.C. 1396a(xx)',
  sourceUrl: 'https://www.govinfo.gov/content/pkg/PLAW-119publ21/pdf/PLAW-119publ21.pdf',
  hoursPerMonth: 80,
  disclaimer:
    'Teaching simplification of H.R. 1 §71119 for a training workshop. Not legal guidance; ' +
    'actual eligibility rules depend on CMS regulations and state policy options.',
} as const;

export const EXEMPTION_CATEGORIES = [
  'caregiver_child',
  'medically_frail',
  'veteran_total_disability',
  'pregnancy_postpartum',
  'tribal_member',
  'inpatient_hardship',
  'treatment_program',
] as const;
export type ExemptionCategory = (typeof EXEMPTION_CATEGORIES)[number];

export const DOC_TYPES = [
  'exemption_request_form',
  'birth_certificate',
  'physician_certification',
  'va_benefit_letter',
  'pregnancy_verification',
  'tribal_enrollment',
  'hospital_discharge',
  'treatment_enrollment',
  'other',
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const CONDITION_CATEGORIES = [
  'blind_or_disabled',
  'substance_use_disorder',
  'disabling_mental_disorder',
  'adl_impairment',
  'serious_complex_condition',
  'none',
] as const;
export type ConditionCategory = (typeof CONDITION_CATEGORIES)[number];

export interface CategoryInfo {
  label: string;
  citation: string;
  statuteSummary: string;
  evidenceDocType: DocType;
  evidenceDescription: string;
}

export const CATEGORY_INFO: Record<ExemptionCategory, CategoryInfo> = {
  caregiver_child: {
    label: 'Parent/caretaker of a child 13 or under',
    citation: 'SSA §1902(xx)(9)(A)(ii)(III)',
    statuteSummary:
      'Excludes a parent, guardian, caretaker relative, or family caregiver of a dependent child 13 years of age and under.',
    evidenceDocType: 'birth_certificate',
    evidenceDescription: "Child's birth certificate naming the applicant as a parent",
  },
  medically_frail: {
    label: 'Medically frail / special medical needs',
    citation: 'SSA §1902(xx)(9)(A)(ii)(V)',
    statuteSummary:
      'Excludes individuals who are medically frail, including blind or disabled individuals, people with a substance use disorder, a disabling mental disorder, a disability that impairs activities of daily living, or a serious or complex medical condition.',
    evidenceDocType: 'physician_certification',
    evidenceDescription: 'Signed physician certification of a qualifying condition',
  },
  veteran_total_disability: {
    label: 'Veteran with total disability rating',
    citation: 'SSA §1902(xx)(9)(A)(ii)(IV)',
    statuteSummary:
      'Excludes a veteran with a disability rated as total under 38 U.S.C. §1155.',
    evidenceDocType: 'va_benefit_letter',
    evidenceDescription: 'VA benefit summary letter showing a total (100%) or individual-unemployability rating',
  },
  pregnancy_postpartum: {
    label: 'Pregnant or postpartum',
    citation: 'SSA §1902(xx)(9)(A)(ii)(IX)',
    statuteSummary:
      'Excludes an individual who is pregnant or entitled to postpartum medical assistance (modeled here as 12 months after delivery).',
    evidenceDocType: 'pregnancy_verification',
    evidenceDescription: 'Signed pregnancy verification from a medical provider',
  },
  tribal_member: {
    label: 'American Indian / Alaska Native',
    citation: 'SSA §1902(xx)(9)(A)(ii)(II)',
    statuteSummary:
      'Excludes an Indian, Urban Indian, California Indian, or individual determined eligible as an Indian for the Indian Health Service.',
    evidenceDocType: 'tribal_enrollment',
    evidenceDescription: 'Tribal enrollment verification letter with an enrollment number',
  },
  inpatient_hardship: {
    label: 'Short-term hardship: inpatient care',
    citation: 'SSA §1902(xx)(3)(B)(ii)(I)',
    statuteSummary:
      'State option: upon request, deems community engagement met for a month in which the individual receives inpatient hospital (or similar-acuity) services.',
    evidenceDocType: 'hospital_discharge',
    evidenceDescription: 'Hospital discharge summary showing inpatient admission and discharge dates',
  },
  treatment_program: {
    label: 'Drug or alcohol treatment program',
    citation: 'SSA §1902(xx)(9)(A)(ii)(VII)',
    statuteSummary:
      'Excludes an individual participating in a drug addiction or alcoholic treatment and rehabilitation program.',
    evidenceDocType: 'treatment_enrollment',
    evidenceDescription: 'Letter from the treatment program confirming current enrollment',
  },
};

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  exemption_request_form: 'Exemption request form',
  birth_certificate: 'Birth certificate',
  physician_certification: 'Physician certification',
  va_benefit_letter: 'VA benefit letter',
  pregnancy_verification: 'Pregnancy verification',
  tribal_enrollment: 'Tribal enrollment letter',
  hospital_discharge: 'Hospital discharge summary',
  treatment_enrollment: 'Treatment program letter',
  other: 'Other / unrecognized',
};

export function isDocType(t: string): t is DocType {
  return DOC_TYPES.some((d) => d === t);
}

/** Display label for a doc_type value returned by ai_extract (falls back to the raw value). */
export function docTypeLabel(t: string): string {
  return isDocType(t) ? DOC_TYPE_LABELS[t] : t;
}
