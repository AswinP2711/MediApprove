import { ClaimOwner, ClaimStatus, FindingSeverity } from '../models/claim.models';

export function statusBadgeClass(status: ClaimStatus): string {
  switch (status) {
    case 'APPROVED': return 'badge badge-success';
    case 'SUBMITTED': return 'badge badge-info';
    case 'UNDER_REVIEW': return 'badge badge-warning';
    case 'NEEDS_INFO': return 'badge badge-orange';
    case 'REJECTED': return 'badge badge-danger';
  }
}

export function statusLabel(status: ClaimStatus): string {
  switch (status) {
    case 'APPROVED': return 'Approved';
    case 'SUBMITTED': return 'Fast-Track Ready';
    case 'UNDER_REVIEW': return 'Under Review';
    case 'NEEDS_INFO': return 'Needs Info';
    case 'REJECTED': return 'Rejected';
  }
}

export function ownerLabel(owner: ClaimOwner): string {
  switch (owner) {
    case 'HOSPITAL': return 'Hospital Desk';
    case 'AI_COPILOT': return 'AI Copilot';
    case 'INSURER_REVIEWER': return 'Insurer Reviewer';
    case 'PATIENT': return 'Patient / Settled';
  }
}

export function severityClass(sev: FindingSeverity): string {
  switch (sev) {
    case 'CRITICAL': return 'badge badge-danger';
    case 'WARNING': return 'badge badge-warning';
    case 'INFO': return 'badge badge-success';
  }
}

export function confidenceTier(conf: number | null | undefined): 'high' | 'mid' | 'low' {
  const val = conf ?? 0;
  if (val >= 0.9) return 'high';
  if (val >= 0.8) return 'mid';
  return 'low';
}

export function formatMoney(amount: number | null | undefined, currency = 'INR'): string {
  const val = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(val);
}

export function computeLosDays(admission?: string, discharge?: string): number | null {
  if (!admission || !discharge) return null;
  const start = new Date(admission);
  const end = new Date(discharge);
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
}

const ACRONYM_MAP: Record<string, string> = {
  AI: 'AI',
  OCR: 'OCR',
  LOS: 'LOS',
  ICU: 'ICU',
  PDF: 'PDF',
  INR: 'INR',
  CAD: 'CAD'
};

const FIELD_LABEL_OVERRIDES: Record<string, string> = {
  patientName: 'Patient Name',
  policyNumber: 'Policy Number',
  hospitalName: 'Hospital Name',
  networkStatus: 'Network Status',
  diagnosis: 'Diagnosis',
  procedureCode: 'Procedure Code',
  admissionDate: 'Admission Date',
  dischargeDate: 'Discharge Date',
  billPeriod: 'Bill Period',
  policyAgeMonths: 'Policy Age (Months)',
  roomRatePerDay: 'Room Rate / Day',
  claimedAmount: 'Claimed Amount'
};

export function humanizeEnum(value?: string | null): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (trimmed === 'SUBMITTED') return 'Fast-Track Ready';
  if (trimmed === 'APPROVED') return 'Approved';
  if (trimmed === 'UNDER_REVIEW') return 'Under Review';
  if (trimmed === 'NEEDS_INFO') return 'Needs Info';
  if (trimmed === 'REJECTED') return 'Rejected';
  if (trimmed === 'IN_NETWORK') return 'In-Network';
  if (trimmed === 'OUT_OF_NETWORK') return 'Out-of-Network';

  return trimmed
    .split(/[_\s]+/)
    .filter(Boolean)
    .map(word => {
      const upper = word.toUpperCase();
      if (ACRONYM_MAP[upper]) return ACRONYM_MAP[upper];
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(' ');
}

export function formatFieldName(key?: string | null): string {
  if (!key) return 'Field';
  if (FIELD_LABEL_OVERRIDES[key]) return FIELD_LABEL_OVERRIDES[key];
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function formatFieldValue(fieldName: string, value?: string | null, currency = 'INR'): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (fieldName === 'networkStatus') {
    return humanizeEnum(trimmed);
  }
  const currencyMatch = trimmed.match(/^(?:₹|\$|INR|Rs\.?)?\s*([0-9]+(?:\.[0-9]+)?)$/i);
  const isMoneyField = fieldName === 'claimedAmount' || fieldName === 'roomRatePerDay'
    || trimmed.startsWith('₹') || trimmed.startsWith('$');
  if (isMoneyField && currencyMatch) {
    return formatMoney(Number(currencyMatch[1]), currency);
  }
  return trimmed;
}

export function patientInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'PT';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_TONES = [
  'avatar-teal',
  'avatar-sky',
  'avatar-indigo',
  'avatar-emerald',
  'avatar-amber'
];

export function avatarToneClass(name?: string | null): string {
  if (!name) return AVATAR_TONES[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
