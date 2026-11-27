export type NetworkStatus = 'IN_NETWORK' | 'OUT_OF_NETWORK';
export type ClaimStatus = 'SUBMITTED' | 'NEEDS_INFO' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
export type ClaimOwner = 'HOSPITAL' | 'AI_COPILOT' | 'INSURER_REVIEWER' | 'PATIENT';
export type DocumentType = 'POLICY' | 'DISCHARGE_SUMMARY' | 'FINAL_BILL' | 'PRESCRIPTION' | 'DIAGNOSTIC_REPORT';
export type FindingCategory = 'MISSING_DOC' | 'COVERAGE' | 'BILLING_ANOMALY' | 'LOS_GUIDELINE';
export type FindingSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type AuditActor = 'SYSTEM_AI' | 'HOSPITAL_USER' | 'REVIEWER';

export interface ClaimSummary {
  id: number;
  claimNumber: string;
  patientName: string;
  policyNumber: string;
  hospitalName: string;
  networkStatus: NetworkStatus;
  diagnosis: string;
  procedureCode: string;
  admissionDate: string;
  dischargeDate: string;
  claimedAmount: number;
  approvedEstimateAmount: number;
  patientPayableAmount: number;
  currency?: string;
  status: ClaimStatus;
  currentOwner: ClaimOwner;
  pendingAction: string;
  delayReason: string | null;
  overallConfidence: number;
  findingCount: number;
  criticalFindingCount: number;
  warningFindingCount: number;
  needsReview: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedField {
  fieldName: string;
  value: string;
  confidence: number;
  sourceSnippet: string;
  documentName: string;
}

export interface BillLineItem {
  code: string;
  description: string;
  category: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  serviceDate: string;
  payable: boolean;
  deductionReason: string | null;
}

export interface ExtractedPacketData {
  patientName: string;
  policyNumber: string;
  hospitalName: string;
  networkStatus: NetworkStatus;
  diagnosis: string;
  procedureCode: string;
  admissionDate: string;
  dischargeDate: string;
  billStartDate?: string;
  billEndDate?: string;
  policyAgeMonths?: number;
  preExistingMentioned?: boolean;
  complicationJustification?: boolean;
  roomDays?: number;
  roomRatePerDay?: number;
  claimedAmount: number;
  lineItems: BillLineItem[];
  fields: ExtractedField[];
  overallConfidence: number;
}

export interface FinancialBreakdown {
  currency?: string;
  claimedAmount: number;
  nonPayableConsumablesDeduction: number;
  roomRentExcessDeduction: number;
  duplicateChargeDeduction: number;
  exclusionOrLimitDeduction: number;
  outOfNetworkCoPay: number;
  approvedEstimateAmount: number;
  patientPayableAmount: number;
  auditedLineItems: BillLineItem[];
}

export interface GuidelineEntry {
  procedureCode: string;
  procedureName: string;
  expectedLosDays: number;
  maxPackageAmount: number;
  clinicalCriteria: string;
}

export interface ClaimDocument {
  id: number;
  claimId: number;
  docType: DocumentType;
  fileName: string;
  contentType: string;
  extractedText: string;
  structuredJson: string;
  extractionConfidence: number;
  uploadedAt: string;
}

export interface RuleFinding {
  id: number;
  claimId: number;
  category: FindingCategory;
  severity: FindingSeverity;
  title: string;
  explanation: string;
  policyClauseCitation: string;
  quotedClauseText: string;
  confidenceScore: number;
}

export interface AuditLogEntry {
  id: number;
  claimId: number;
  timestamp: string;
  actor: AuditActor;
  action: string;
  previousStatus: ClaimStatus;
  newStatus: ClaimStatus;
  notes: string;
}

export interface ClaimDetail {
  id: number;
  claimNumber: string;
  patientName: string;
  policyNumber: string;
  hospitalName: string;
  networkStatus: NetworkStatus;
  diagnosis: string;
  procedureCode: string;
  admissionDate: string;
  dischargeDate: string;
  claimedAmount: number;
  approvedEstimateAmount: number;
  patientPayableAmount: number;
  currency?: string;
  status: ClaimStatus;
  currentOwner: ClaimOwner;
  pendingAction: string;
  delayReason: string | null;
  overallConfidence: number;
  plainLanguageSummary: string;
  createdAt: string;
  updatedAt: string;
  extractedData: ExtractedPacketData | null;
  financialBreakdown: FinancialBreakdown | null;
  guideline: GuidelineEntry | null;
  documents: ClaimDocument[];
  findings: RuleFinding[];
  auditLogs: AuditLogEntry[];
}

export interface PolicyClause {
  clauseNumber: string;
  title: string;
  category: string;
  clauseText: string;
}

export interface SamplePacket {
  preset: string;
  title: string;
  description: string;
  files: {
    fileName: string;
    docType: DocumentType;
    contentType: string;
    content: string;
    base64Encoded: boolean;
  }[];
}

export interface DecisionRequest {
  decision: 'APPROVE' | 'QUERY_HOSPITAL' | 'REJECT';
  notes: string;
  approvedAmountOverride?: number | null;
}

export interface UpdateExtractedFieldsRequest {
  patientName?: string | null;
  policyNumber?: string | null;
  hospitalName?: string | null;
  networkStatus?: NetworkStatus | null;
  diagnosis?: string | null;
  procedureCode?: string | null;
  admissionDate?: string | null;
  dischargeDate?: string | null;
  claimedAmount?: number | null;
  roomRatePerDay?: number | null;
  policyAgeMonths?: number | null;
  preExistingMentioned?: boolean | null;
  complicationJustification?: boolean | null;
}
