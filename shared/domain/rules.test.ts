import { describe, expect, it } from 'vitest';
import { isExtractionField, type Extraction } from './extraction';
import { evaluateCase, namesMatch, type CaseFacts } from './rules';

const f = (fields: Record<string, string | number | boolean | null>, confidence = 1): Extraction => {
  const out: Extraction = {};
  for (const [k, v] of Object.entries(fields)) if (isExtractionField(k)) out[k] = { value: v, confidence, citationIds: [] };
  return out;
};

const form = (category: string) => ({
  documentId: 'D1',
  fileName: '01_exemption_request_form.pdf',
  fields: f({ doc_type: 'exemption_request_form', person_name: 'Ana Ruiz', signature_present: true, requested_exemption: category }),
});

const base = (category: CaseFacts['requestedCategory'], evidence: Extraction): CaseFacts => ({
  caseId: 'EX-TEST',
  applicant: { fullName: 'Ana Ruiz', dob: '1990-05-01', medicaidId: 'RV-0000-0000' },
  requestedCategory: category,
  effectiveMonth: '2027-01',
  submittedDate: '2026-11-20',
  documents: [form(category), { documentId: 'D2', fileName: '02.pdf', fields: evidence }],
});

describe('rules', () => {
  it('requires explicit inpatient evidence even when the dates overlap', () => {
    const facts = base('inpatient_hardship', f({
      doc_type: 'hospital_discharge',
      person_name: 'Ana Ruiz',
      admission_date: '2027-01-02',
      discharge_date: '2027-01-05',
      inpatient_stay: null,
    }));
    expect(evaluateCase(facts).outcome).toBe('manual_review');
    const evidence = facts.documents[1];
    if (!evidence) throw new Error('Missing test evidence document');
    evidence.fields.inpatient_stay = { value: true, confidence: 1, citationIds: [] };
    expect(evaluateCase(facts).outcome).toBe('approve');
  });

  it.each(['signature_present', 'person_name', 'requested_exemption'] as const)(
    'flags low confidence on request form field %s',
    (field) => {
      const facts = base('veteran_total_disability', f({
        doc_type: 'va_benefit_letter',
        person_name: 'Ana Ruiz',
        combined_rating_percent: 100,
      }));
      expect(evaluateCase(facts).outcome).toBe('approve');
      const extraction = facts.documents[0]?.fields[field];
      if (!extraction) throw new Error(`Missing test form field: ${field}`);
      extraction.confidence = 0.1;
      expect(evaluateCase(facts).outcome).toBe('manual_review');
    },
  );

  it('ignores low confidence on fields the category does not use', () => {
    const ev = {
      ...f({ doc_type: 'birth_certificate', person_name: 'Leo Ruiz', person_dob: '2012-01-01', parent_names: 'Ana Ruiz; Juan Ruiz' }),
      signature_present: { value: true, confidence: 0.4, citationIds: [] },
    };
    expect(evaluateCase(base('caregiver_child', ev)).outcome).toBe('deny');
  });

  it('flags low confidence on a decisive field', () => {
    const ev = {
      ...f({ doc_type: 'va_benefit_letter', person_name: 'Ana Ruiz', individual_unemployability: false }),
      combined_rating_percent: { value: 100, confidence: 0.5, citationIds: [] },
    };
    expect(evaluateCase(base('veteran_total_disability', ev)).outcome).toBe('manual_review');
  });

  it('matches "Last, First M." names', () => {
    expect(namesMatch('Ruiz, Ana M.', 'Ana Ruiz')).toBe(true);
    expect(namesMatch('Anna Ruiz', 'Ana Ruiz')).toBe(false);
  });
});
