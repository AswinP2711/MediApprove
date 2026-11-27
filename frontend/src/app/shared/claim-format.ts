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
    case 'HOSPITAL': return 'Hospital';
    case 'AI_COPILOT': return 'AI Copilot';
    case 'INSURER_REVIEWER': return 'Insurer Reviewer';
    case 'PATIENT': return 'Patient / Settled';
  }
}

export function severityClass(sev: FindingSeverity): string {
  switch (sev) {
    case 'CRITICAL': return 'badge badge-danger';
    case 'WARNING': return 'badge badge-warning';
    case 'INFO': return 'badge badge-info';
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
