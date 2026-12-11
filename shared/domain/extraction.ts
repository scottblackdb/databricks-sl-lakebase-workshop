/**
 * The single ai_extract schema applied to every parsed applicant document.
 *
 * One union schema keeps the workshop SQL simple: every document is parsed with
 * ai_parse_document, then ai_extract pulls `doc_type` plus every field below.
 * Fields that don't apply to a document come back null. The rules in rules.ts
 * read only the fields relevant to each document type.
 *
 * Format: ai_extract v2.x JSON schema — top-level map of field -> {type, description};
 * enums use {"type":"enum","labels":[...]}. Verified against a live warehouse.
 */
import { z } from 'zod';
import { CONDITION_CATEGORIES, DOC_TYPES, EXEMPTION_CATEGORIES } from './catalog';

type FieldType = 'string' | 'integer' | 'number' | 'boolean';
interface ScalarField {
  type: FieldType;
  description: string;
}
interface EnumField {
  type: 'enum';
  labels: readonly string[];
  description: string;
}
type SchemaField = ScalarField | EnumField;

const date = (what: string): ScalarField => ({
  type: 'string',
  description: `${what}, formatted YYYY-MM-DD. Null if not present.`,
});
const text = (description: string): ScalarField => ({ type: 'string', description });
const bool = (description: string): ScalarField => ({ type: 'boolean', description });

export const EXTRACTION_FIELDS = {
  doc_type: {
    type: 'enum',
    labels: DOC_TYPES,
    description: 'Which kind of document this is.',
  },
  person_name: text(
    'Full name of the person the document is about (applicant, patient, veteran, member, or program participant). For a birth certificate, use the CHILD.',
  ),
  person_dob: date('Date of birth of the person the document is about'),
  document_date: date('Date the document was issued, signed, or certified'),
  signature_present: bool('True if a handwritten or electronic signature appears on the document.'),
  issuer_name: text('Name of the issuing provider, agency, facility, tribe, or program.'),

  // exemption_request_form
  medicaid_id: text('Applicant Medicaid ID on the request form, e.g. CM-1234-5678.'),
  county: text('County of residence on the request form.'),
  requested_exemption: {
    type: 'enum',
    labels: [...EXEMPTION_CATEGORIES, 'none'],
    description: 'Exemption category checked on the request form. Use none for other documents.',
  },

  // birth_certificate
  parent_names: text('Names of the parents listed on a birth certificate, separated by semicolons.'),

  // physician_certification
  condition_category: {
    type: 'enum',
    labels: CONDITION_CATEGORIES,
    description: 'Qualifying condition category certified by the physician. Use none if absent.',
  },
  expected_duration_months: {
    type: 'integer',
    description: 'Expected duration of the condition in months (12 if "12 months or longer"). Null if absent.',
  },

  // va_benefit_letter
  combined_rating_percent: {
    type: 'integer',
    description: 'VA combined disability rating percentage. Null if absent.',
  },
  individual_unemployability: bool(
    'True if the VA letter states the veteran is paid at the 100% rate due to individual unemployability (TDIU).',
  ),

  // pregnancy_verification
  expected_delivery_date: date('Expected delivery (due) date'),
  delivery_date: date('Actual delivery date, if the pregnancy has ended'),

  // tribal_enrollment
  enrollment_number: text('Tribal enrollment or membership number.'),

  // hospital_discharge
  admission_date: date('Inpatient admission date'),
  discharge_date: date('Inpatient discharge date'),
  inpatient_stay: bool('True if the document describes an inpatient (not outpatient/ER-only) stay.'),

  // treatment_enrollment
  program_admission_date: date('Date the participant entered the treatment program'),
  currently_enrolled: bool('True if the letter states the participant is currently enrolled and participating.'),
} satisfies Record<string, SchemaField>;

export type ExtractionFieldName = keyof typeof EXTRACTION_FIELDS;
export function isExtractionField(name: string): name is ExtractionFieldName {
  return Object.prototype.hasOwnProperty.call(EXTRACTION_FIELDS, name);
}

export const EXTRACTION_FIELD_NAMES: ExtractionFieldName[] = Object.keys(EXTRACTION_FIELDS).filter(isExtractionField);

export const EXTRACTION_SCHEMA_JSON = JSON.stringify(EXTRACTION_FIELDS);

export const EXTRACTION_INSTRUCTIONS =
  'These are documents submitted by a Medicaid applicant to support a request for exemption from ' +
  'community engagement (work) requirements. Extract only what is written on the document. ' +
  'Return null for any field that does not appear. Normalize all dates to YYYY-MM-DD.';

/** One extracted field as stored by the app (from ai_extract v2.1 response). */
export interface ExtractedValue<T = string | number | boolean | null> {
  value: T;
  confidence: number | null;
  citationIds: number[];
}

/** Bounding-box citation from ai_extract v2.1 when the input is ai_parse_document output. */
export interface BBoxCitation {
  id: number;
  bbox: { coord: [number, number, number, number]; page_id: number }[];
}

export type Extraction = Partial<Record<ExtractionFieldName, ExtractedValue>>;

const ScalarValue = z.union([z.string(), z.number(), z.boolean(), z.null()]).catch(null);

const BBoxCitationSchema = z.object({
  id: z.number(),
  bbox: z.array(z.object({ coord: z.tuple([z.number(), z.number(), z.number(), z.number()]), page_id: z.number() })),
});

/** Shape of the ai_extract v2.1 VARIANT (as JSON) when citations and confidence scores are enabled. */
const RawExtraction = z.object({
  response: z
    .record(
      z.string(),
      z
        .object({
          value: ScalarValue.optional(),
          // Fields absent from a document come back with null confidence and citations.
          confidence_score: z.number().nullish(),
          citation_ids: z.array(z.number()).nullish(),
        })
        .nullable(),
    )
    .nullish(),
  metadata: z.object({ citations: z.array(z.unknown()).nullish() }).nullish(),
  error_message: z.string().nullable().optional(),
});

/** Normalize the raw ai_extract v2.1 VARIANT (as JSON) into the app's Extraction shape. */
export function normalizeExtraction(raw: unknown): {
  fields: Extraction;
  citations: BBoxCitation[];
  error: string | null;
} {
  const json: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const parsed = RawExtraction.safeParse(json);
  if (!parsed.success) return { fields: {}, citations: [], error: `Unexpected ai_extract output: ${parsed.error.message}` };
  const r = parsed.data;
  const fields: Extraction = {};
  for (const name of EXTRACTION_FIELD_NAMES) {
    const f = r.response?.[name];
    if (!f) continue;
    const v = f.value ?? null;
    fields[name] = {
      value: v === '' ? null : v,
      confidence: f.confidence_score ?? null,
      citationIds: f.citation_ids ?? [],
    };
  }
  const citations = (r.metadata?.citations ?? []).flatMap((c) => {
    const ok = BBoxCitationSchema.safeParse(c);
    return ok.success ? [ok.data] : [];
  });
  return { fields, citations, error: r.error_message ?? null };
}
