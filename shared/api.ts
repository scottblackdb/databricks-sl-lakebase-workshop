/** JSON shapes exchanged between the Express server and the React client. */
import type { ExemptionCategory } from './domain/catalog';
import type { BBoxCitation, Extraction } from './domain/extraction';
import type { Recommendation } from './domain/rules';

export type CaseStatus = 'new' | 'in_review' | 'info_requested' | 'decided';
export type CaseSet = 'production' | 'training' | 'history';
export type CaseQueue = 'open' | 'mine' | 'decided' | 'training' | 'all';
export type AnalysisStatus = 'not_started' | 'running' | 'partial' | 'complete';

export interface CaseSummary {
  caseId: string;
  caseSet: CaseSet;
  applicantName: string;
  county: string;
  requestedCategory: ExemptionCategory;
  effectiveMonth: string;
  submittedAt: string;
  status: CaseStatus;
  assignedTo: string | null;
  mine: boolean;
  documentCount: number;
  analysisStatus: AnalysisStatus;
  lastDecision: string | null;
}

export interface CaseListCounts extends Record<CaseQueue, number> {
  unassignedOpen: number;
  myOpen: number;
  aiReadyOpen: number;
  approved: number;
  denied: number;
}

export interface CaseListResponse {
  items: CaseSummary[];
  /** Number of cases matching the queue, search, and category filters. */
  total: number;
  /** Actual page returned (the server clamps out-of-range requests to the last page). */
  page: number;
  pageSize: number;
  totalPages: number;
  /** Unfiltered queue totals used by KPI cards and filter badges. */
  counts: CaseListCounts;
}

export interface ParsedElement {
  id: number;
  type: string;
  content: string | null;
  bbox: { coord: [number, number, number, number]; page_id: number }[];
}

export interface DocumentAnalysis {
  status: 'running' | 'succeeded' | 'failed';
  docType: string | null;
  fields: Extraction;
  citations: BBoxCitation[];
  pages: { id: number; image_uri: string }[];
  elements: ParsedElement[];
  error: string | null;
  durationMs: number | null;
  analyzedAt: string;
  analyzedBy: string | null;
}

export interface DocumentView {
  documentId: string;
  fileName: string;
  volumePath: string;
  analysis: DocumentAnalysis | null;
}

export interface DecisionInput {
  decision: 'approve' | 'deny' | 'request_info';
  reasonCode: string;
  notes?: string;
  exemptionStart?: string;
  exemptionEnd?: string;
}

export interface DecisionRecord {
  decisionId: number;
  decision: 'approve' | 'deny' | 'request_info';
  reasonCode: string;
  notes: string | null;
  aiRecommendation: string | null;
  aiConfidence: number | null;
  overrodeAi: boolean;
  exemptionStart: string | null;
  exemptionEnd: string | null;
  decidedBy: string;
  decidedAt: string;
}

export interface AuditEntry {
  actor: string;
  action: string;
  details: unknown;
  at: string;
}

export interface CaseDetail {
  caseId: string;
  caseSet: CaseSet;
  status: CaseStatus;
  assignedTo: string | null;
  mine: boolean;
  applicant: { applicantId: string; fullName: string; dob: string; medicaidId: string; county: string };
  requestedCategory: ExemptionCategory;
  effectiveMonth: string;
  submittedAt: string;
  documents: DocumentView[];
  analysisStatus: AnalysisStatus;
  analysisSql: string | null;
  recommendation: Recommendation | null;
  aiConfidence: number | null;
  decisions: DecisionRecord[];
  audit: AuditEntry[];
}

export interface HealthInfo {
  ok: boolean;
  user: string;
  database: {
    ok: boolean;
    error?: string;
    hint?: string;
    endpoint: string | null;
    branch: string | null;
    host: string | null;
  };
  warehouseConfigured: boolean;
  volume: string | null;
  counts?: { production: number; training: number; open: number; decided: number };
}

export const REASON_CODES: Record<'approve' | 'deny' | 'request_info', { code: string; label: string }[]> = {
  approve: [
    { code: 'meets_exemption_criteria', label: 'Meets exemption criteria' },
    { code: 'not_applicable_individual', label: 'Not an applicable individual (age)' },
    { code: 'caseworker_verified_identity', label: 'Identity verified by caseworker' },
  ],
  deny: [
    { code: 'criteria_not_met', label: 'Exemption criteria not met' },
    { code: 'outside_eligible_period', label: 'Outside the eligible period' },
    { code: 'evidence_contradicts_request', label: 'Evidence contradicts the request' },
  ],
  request_info: [
    { code: 'missing_evidence', label: 'Missing supporting evidence' },
    { code: 'missing_signature', label: 'Missing signature' },
    { code: 'expired_evidence', label: 'Evidence is out of date' },
    { code: 'identity_mismatch', label: 'Name or date of birth mismatch' },
  ],
};
