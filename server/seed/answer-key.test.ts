import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRACTION_FIELD_NAMES, type Extraction } from '../../shared/domain/extraction';
import { EXEMPTION_CATEGORIES } from '../../shared/domain/catalog';
import { evaluateCase, type CaseFacts } from '../../shared/domain/rules';
import { z } from 'zod';
import { SeedCaseSchema } from '../db/seed';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');

type SeedCase = z.infer<typeof SeedCaseSchema>;

const cases = z.array(SeedCaseSchema).parse(JSON.parse(readFileSync(path.join(here, 'cases.json'), 'utf8')));

function factsFor(testCase: SeedCase): CaseFacts {
  return {
    caseId: testCase.caseId,
    applicant: {
      fullName: testCase.applicant.fullName,
      dob: testCase.applicant.dob,
      medicaidId: testCase.applicant.medicaidId,
    },
    requestedCategory: testCase.requestedCategory,
    effectiveMonth: testCase.effectiveMonth,
    submittedDate: testCase.submittedDate,
    documents: testCase.documents.map((document) => {
      const groundTruth = testCase.groundTruth[document.documentId];
      const fields: Extraction = Object.fromEntries(
        Object.entries(groundTruth ?? {}).map(([name, value]) => [name, { value, confidence: 1, citationIds: [] }]),
      );
      return { documentId: document.documentId, fileName: document.fileName, fields };
    }),
  };
}

describe('synthetic packet answer key', () => {
  it.each(cases)('$caseId produces the expected rules outcome', (testCase) => {
    const recommendation = evaluateCase(factsFor(testCase));
    expect(recommendation.outcome, JSON.stringify(recommendation.checks, null, 2)).toBe(testCase.expected.outcome);
  });

  it('has a file on disk for every document and a matching declared type', () => {
    for (const testCase of cases) {
      for (const document of testCase.documents) {
        const file = path.join(repoRoot, 'packets', document.relPath);
        expect(existsSync(file), `${testCase.caseId}: missing ${file}`).toBe(true);
        expect(document.fileName).toBe(path.basename(document.relPath));
        expect(testCase.groundTruth[document.documentId]?.doc_type).toBe(document.docType);
      }
    }
  });

  it('uses unique case, applicant and document IDs', () => {
    const caseIds = cases.map((testCase) => testCase.caseId);
    const applicantIds = cases.map((testCase) => testCase.applicant.applicantId);
    const documentIds = cases.flatMap((testCase) => testCase.documents.map((document) => document.documentId));
    const medicaidIds = cases.map((testCase) => testCase.applicant.medicaidId);
    expect(new Set(caseIds).size).toBe(caseIds.length);
    expect(new Set(applicantIds).size).toBe(applicantIds.length);
    expect(new Set(documentIds).size).toBe(documentIds.length);
    expect(new Set(medicaidIds).size).toBe(medicaidIds.length);
  });

  it('uses only fields declared by the union extraction schema', () => {
    const allowed = new Set<string>(EXTRACTION_FIELD_NAMES);
    for (const testCase of cases) {
      for (const [documentId, fields] of Object.entries(testCase.groundTruth)) {
        for (const field of Object.keys(fields)) {
          expect(allowed.has(field), `${testCase.caseId}/${documentId}: unknown field ${field}`).toBe(true);
        }
      }
    }
  });

  it('covers the requested set sizes and scanned-document counts', () => {
    const production = cases.filter((testCase) => testCase.set === 'production');
    const training = cases.filter((testCase) => testCase.set === 'training');
    expect(production).toHaveLength(150);
    expect(training).toHaveLength(12);
    expect(new Set(production.map((testCase) => testCase.requestedCategory))).toEqual(new Set(EXEMPTION_CATEGORIES));
    expect(new Set(production.map((testCase) => testCase.expected.outcome))).toEqual(
      new Set(['approve', 'deny', 'request_info', 'manual_review']),
    );
    expect(
      production.flatMap((testCase) => testCase.documents).filter((document) => document.fileName.endsWith('.png')),
    ).toHaveLength(3);
    expect(
      training.flatMap((testCase) => testCase.documents).filter((document) => document.fileName.endsWith('.png')),
    ).toHaveLength(3);
  });
});
