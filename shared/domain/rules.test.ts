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
