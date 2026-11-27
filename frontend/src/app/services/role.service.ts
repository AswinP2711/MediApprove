import { Injectable, computed, signal } from '@angular/core';

export type StakeholderRoleId = 'INSURER_REVIEWER' | 'HOSPITAL_DESK' | 'PATIENT';

export interface RoleDefinition {
  id: StakeholderRoleId;
  label: string;
  shortLabel: string;
  summary: string;
  permissionDetail: string;
  shortcut: string;
  accent: 'emerald' | 'sky' | 'amber';
}

const STORAGE_KEY = 'mediapprove_active_role';

export const STAKEHOLDER_ROLES: readonly RoleDefinition[] = [
  {
    id: 'INSURER_REVIEWER',
    label: 'Insurer Adjudicator',
    shortLabel: 'Insurer Adjudicator',
    summary: 'Full Adjudication & Override',
    permissionDetail: 'Approve, Query, Reject, Override INR & Re-run Rules',
    shortcut: 'Alt+1',
    accent: 'emerald'
  },
  {
    id: 'HOSPITAL_DESK',
    label: 'Hospital TPA Desk',
    shortLabel: 'Hospital TPA Desk',
    summary: 'Packet Intake & Doc Upload',
    permissionDetail: 'Submit Packets, Fix Docs & Read-Only Workbench',
    shortcut: 'Alt+2',
    accent: 'sky'
  },
  {
    id: 'PATIENT',
    label: 'Patient / Family',
    shortLabel: 'Patient / Family',
    summary: 'Plain-Language Tracker',
    permissionDetail: 'Care Pass Status & Coverage Breakdown Only',
    shortcut: 'Alt+3',
    accent: 'amber'
  }
];

@Injectable({ providedIn: 'root' })
export class RoleService {
  readonly roles = STAKEHOLDER_ROLES;
  readonly activeRole = signal<StakeholderRoleId>(this.readInitialRole());

  readonly currentRole = computed<RoleDefinition>(() => {
    const id = this.activeRole();
    return this.roles.find(r => r.id === id) ?? this.roles[0];
  });

  readonly isInsurer = computed(() => this.activeRole() === 'INSURER_REVIEWER');
  readonly isHospitalDesk = computed(() => this.activeRole() === 'HOSPITAL_DESK');
  readonly isPatient = computed(() => this.activeRole() === 'PATIENT');

  readonly canAdjudicate = computed(() => this.activeRole() === 'INSURER_REVIEWER');
  readonly canAccessReviewerWorkbench = computed(() => this.activeRole() !== 'PATIENT');
  readonly canEditClaimDocs = computed(() => this.activeRole() !== 'PATIENT');

  setRole(roleId: StakeholderRoleId): RoleDefinition {
    this.activeRole.set(roleId);
    try {
      sessionStorage.setItem(STORAGE_KEY, roleId);
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return this.currentRole();
  }

  private readInitialRole(): StakeholderRoleId {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved === 'INSURER_REVIEWER' || saved === 'HOSPITAL_DESK' || saved === 'PATIENT') {
        return saved;
      }
    } catch {
      // Ignore storage failures
    }
    return 'INSURER_REVIEWER';
  }
}
