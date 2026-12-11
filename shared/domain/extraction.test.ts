import { describe, expect, it } from 'vitest';
import { normalizeExtraction } from './extraction';

// Shape returned by ai_extract v2.1 (citations + confidence) on a live warehouse.
const RAW = {
  error_message: null,
  metadata: {
    chunk_type: 'bbox',
    citations: [
      { id: 0, bbox: [{ coord: [177, 327, 1452, 925], page_id: 0 }] },
      { id: 1, bbox: [{ coord: [571, 889, 822, 923], page_id: 0 }] },
    ],
    version: '2.1',
  },
  response: {
    doc_type: { value: 'va_benefit_letter', confidence_score: 0.95, citation_ids: [0] },
    combined_rating_percent: { value: 70, confidence_score: 0.95, citation_ids: [1] },
    // Fields not present on the document: null value, confidence and citations.
    discharge_date: { value: null, confidence_score: null, citation_ids: null },
    parent_names: { value: null, confidence_score: null, citation_ids: [] },
  },
};

describe('normalizeExtraction', () => {
  it('accepts null confidence/citations for absent fields', () => {
    const out = normalizeExtraction(JSON.stringify(RAW));
    expect(out.error).toBeNull();
    expect(out.fields.combined_rating_percent).toEqual({ value: 70, confidence: 0.95, citationIds: [1] });
    expect(out.fields.discharge_date).toEqual({ value: null, confidence: null, citationIds: [] });
    expect(out.citations).toHaveLength(2);
  });

  it('reports unexpected shapes instead of throwing', () => {
    expect(normalizeExtraction({ response: 'nope' }).error).toMatch(/Unexpected ai_extract output/);
  });
});
