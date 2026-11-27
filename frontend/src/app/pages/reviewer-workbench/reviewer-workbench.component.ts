import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { RoleService } from '../../services/role.service';
import { ToastService } from '../../services/toast.service';
import { ClaimDetail, ClaimSummary } from '../../models/claim.models';
import {
  computeLosDays,
  confidenceTier,
  formatFieldName,
  formatFieldValue,
  humanizeEnum,
  severityClass,
  statusBadgeClass,
  statusLabel
} from '../../shared/claim-format';

@Component({
  selector: 'app-reviewer-workbench',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <h1>Reviewer Adjudication Cockpit</h1>
          <p class="muted">Inspect flagged policy clauses, billing deductions, and low-confidence OCR packets before issuing authorization.</p>
        </div>
        <button class="btn" (click)="loadQueue()">
          <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>
          </svg>
          <span>Refresh Queue</span>
        </button>
      </div>

      <div class="wb-layout">
        <!-- Left Review Queue Rail -->
        <aside class="card queue-rail">
          <h2 class="card-title">
            <span>Review Queue</span>
            <span class="badge badge-neutral mono">{{ queue().length }}</span>
          </h2>
          @if (queue().length === 0) {
            <p class="small muted">No claims currently pending reviewer action.</p>
          }
          @for (item of queue(); track item.id) {
            <button
              class="queue-item"
              [class.active]="selectedDetail()?.id === item.id"
              (click)="selectClaim(item.id)"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <strong class="mono">{{ item.claimNumber }}</strong>
                <span [class]="statusBadgeClass(item.status)">{{ statusLabel(item.status) }}</span>
              </div>
              <div class="small" style="margin-top: 5px; font-weight: 600; color: var(--text);">{{ item.patientName }}</div>
              <div class="small muted wrap-cell">{{ item.diagnosis || item.procedureCode }}</div>
              <div class="small" style="margin-top: 7px; display: flex; justify-content: space-between; align-items: center;">
                <span class="mono" style="font-weight: 700;">{{ item.claimedAmount | currency:(item.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</span>
                <span class="badge" [class]="confidenceTier(item.overallConfidence) === 'high' ? 'badge-success' : confidenceTier(item.overallConfidence) === 'mid' ? 'badge-warning' : 'badge-danger'">
                  {{ ((item.overallConfidence || 0) * 100) | number:'1.0-0' }}%
                </span>
              </div>
            </button>
          }
        </aside>

        <!-- Center & Right Split Workspace -->
        @if (activeDetailList().length > 0) {
          @for (c of activeDetailList(); track c.id) {
            <div class="split-pane view-enter">
            <!-- Evidence & Policy Citations -->
            <div class="card">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-bottom: 14px; flex-wrap: wrap;">
                <div style="display: flex; align-items: center; gap: 14px;">
                  <!-- SVG Radial Confidence Gauge -->
                  <div class="radial-gauge" [style.color]="gaugeColor(c.overallConfidence)">
                    <svg viewBox="0 0 64 64">
                      <circle cx="32" cy="32" r="26" fill="none" stroke="#E2E8F0" stroke-width="5.5" />
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="5.5"
                        stroke-linecap="round"
                        [attr.stroke-dasharray]="163.36"
                        [attr.stroke-dashoffset]="163.36 * (1 - (c.overallConfidence || 0))"
                      />
                    </svg>
                    <span class="radial-val">{{ ((c.overallConfidence || 0) * 100) | number:'1.0-0' }}%</span>
                  </div>
                  <div>
                    <h2 style="margin: 0; font-size: 19px;">
                      <span class="mono">{{ c.claimNumber }}</span> — {{ c.patientName }}
                    </h2>
                    <div class="small muted">{{ c.hospitalName }} · Policy <span class="mono">{{ c.policyNumber }}</span></div>
                  </div>
                </div>
                <a [routerLink]="['/claims', c.id]" class="btn btn-sm">Full Tracker ↗</a>
              </div>

              <div class="evidence-strip">
                <div><span class="small muted">Claimed</span><div class="num-tabular" style="font-family: var(--font-display); font-size: 16px;"><strong>{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</strong></div></div>
                <div><span class="small muted">Est. Covered</span><div class="num-tabular" style="font-family: var(--font-display); font-size: 16px; color: var(--emerald-text);"><strong>{{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</strong></div></div>
                <div><span class="small muted">Patient Owed</span><div class="num-tabular" style="font-family: var(--font-display); font-size: 16px; color: var(--orange);"><strong>{{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</strong></div></div>
                <div>
                  <span class="small muted">Stay / Guideline</span>
                  <div class="mono">
                    <strong>{{ computeLosDays(c.admissionDate, c.dischargeDate) }}d</strong>
                    @if (c.guideline) { / {{ c.guideline.expectedLosDays }}d }
                  </div>
                </div>
              </div>

              <h3 style="font-size: 14px; margin: 18px 0 10px;">Rule Findings &amp; Exact Policy Citations</h3>
              @for (f of c.findings; track f.id) {
                <div class="evidence-card" [class]="'sev-' + f.severity">
                  <div style="display: flex; gap: 6px; align-items: center; justify-content: space-between; flex-wrap: wrap;">
                    <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                      <span [class]="severityClass(f.severity)">{{ f.severity === 'INFO' ? 'VERIFIED' : f.severity }}</span>
                      <strong>{{ f.title }}</strong>
                    </div>
                    <span class="small muted mono">{{ ((f.confidenceScore || 0) * 100) | number:'1.0-0' }}%</span>
                  </div>
                  <div class="small" style="margin-top: 6px;">{{ f.explanation }}</div>
                  @if (f.policyClauseCitation) {
                    <div class="clause-quote">
                      <strong>{{ f.policyClauseCitation }}:</strong> “{{ f.quotedClauseText }}”
                    </div>
                  }
                </div>
              }

              @if (c.extractedData?.fields?.length) {
                <h3 style="font-size: 14px; margin: 18px 0 8px;">Extracted Packet Fields</h3>
                <div class="fields-mini">
                  @for (fld of c.extractedData!.fields; track fld.fieldName + fld.documentName + $index) {
                    <div class="field-chip">
                      <span class="small muted">{{ formatFieldName(fld.fieldName) }}:</span>
                      <strong>{{ formatFieldValue(fld.fieldName, fld.value, c.currency || 'INR') }}</strong>
                      <span class="small muted mono">({{ (fld.confidence * 100) | number:'1.0-0' }}%)</span>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Sticky Adjudication Cockpit & Vertical Audit Timeline -->
            <div class="card sticky-panel">
              <h2 class="card-title">
                <span>Adjudication Decision</span>
                @if (!roleService.canAdjudicate()) {
                  <span class="badge badge-warning">Read-Only</span>
                }
              </h2>

              @if (roleService.isHospitalDesk()) {
                <div class="role-lock-banner" role="status">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                  <div>
                    <strong>Hospital Desk View — Adjudication Locked to Insurer</strong>
                    <div>Switch role to <strong>Insurer Adjudicator (Alt+1)</strong> in the navbar to approve, query, override amounts, or reject claims.</div>
                  </div>
                </div>
              }

              @if (actionMessage()) {
                <div class="alert alert-success">{{ actionMessage() }}</div>
              }
              @if (actionError()) {
                <div class="alert alert-danger">{{ actionError() }}</div>
              }

              <form [formGroup]="decisionForm" class="decision-form">
                <label class="small" style="font-weight: 700;">
                  Approved Amount Override (optional, INR / ₹)
                  <input class="input mono" type="number" step="0.01" formControlName="approvedAmountOverride" placeholder="Leave blank to use AI/rule estimate (₹)" style="margin-top: 4px;" />
                </label>

                <label class="small" style="font-weight: 700;">
                  Reviewer Notes / Query Reason
                  <textarea class="textarea" rows="3" formControlName="notes" placeholder="Required when querying hospital or rejecting claim..." style="margin-top: 4px;"></textarea>
                </label>

                <div class="decision-grid">
                  <button
                    type="button"
                    class="btn btn-success decision-approve"
                    [disabled]="submitting() || !roleService.canAdjudicate()"
                    [title]="roleService.canAdjudicate() ? 'Approve cashless authorization' : 'Locked to Insurer Adjudicator (Alt+1)'"
                    (click)="decide('APPROVE')"
                  >
                    ✓ Approve Cashless
                  </button>
                  <div class="decision-subrow">
                    <button
                      type="button"
                      class="btn btn-warning"
                      [disabled]="submitting() || !roleService.canAdjudicate()"
                      [title]="roleService.canAdjudicate() ? 'Query hospital for clarification' : 'Locked to Insurer Adjudicator (Alt+1)'"
                      (click)="decide('QUERY_HOSPITAL')"
                    >
                      ? Query Hospital
                    </button>
                    <button
                      type="button"
                      class="btn btn-danger"
                      [disabled]="submitting() || !roleService.canAdjudicate()"
                      [title]="roleService.canAdjudicate() ? 'Reject claim' : 'Locked to Insurer Adjudicator (Alt+1)'"
                      (click)="decide('REJECT')"
                    >
                      ✕ Reject Claim
                    </button>
                  </div>
                </div>
              </form>

              <h3 style="font-size: 14px; margin: 20px 0 10px;">Immutable Audit Trail</h3>
              <div class="audit-timeline audit-scroll">
                @for (log of c.auditLogs; track log.id) {
                  <div class="tl-item">
                    <span class="tl-dot" [class]="'actor-' + log.actor">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="4"/></svg>
                    </span>
                    <div style="display: flex; justify-content: space-between; gap: 6px;">
                      <strong class="small">{{ humanizeEnum(log.action) }}</strong>
                      <span class="small muted mono">{{ log.timestamp | date:'short' }}</span>
                    </div>
                    <div class="small muted" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span>{{ humanizeEnum(log.actor) }}</span>
                      <span class="badge badge-neutral" style="font-size: 10px; padding: 1px 6px;">{{ humanizeEnum(log.previousStatus) }} → {{ humanizeEnum(log.newStatus) }}</span>
                    </div>
                    <div class="small" style="margin-top: 2px;">{{ log.notes }}</div>
                  </div>
                }
              </div>
            </div>
          </div>
          }
        } @else {
          <div class="card"><p class="muted">Select a claim from the review queue to inspect evidence and record a decision.</p></div>
        }
      </div>
    </div>
  `,
  styles: [`
    .wb-layout { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 18px; align-items: start; }
    .queue-rail { padding: 16px; }
    .queue-item { position: relative; width: 100%; text-align: left; background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 12px; padding: 11px 12px; margin-bottom: 9px; cursor: pointer; font-family: inherit; transition: border-color 180ms var(--ease-out), background-color 180ms var(--ease-out), transform 160ms var(--ease-out), box-shadow 180ms var(--ease-out); }
    @media (hover: hover) and (pointer: fine) { .queue-item:hover { transform: translateY(-2px); border-color: #94A3B8; } }
    .queue-item:active { transform: scale(0.98); }
    .queue-item.active { border-color: var(--primary); background: #F0FDFA; box-shadow: 0 2px 10px rgba(13, 148, 136, 0.12); }
    .split-pane { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.9fr); gap: 18px; align-items: start; }
    .evidence-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; padding: 12px; background: var(--surface-subtle); border-radius: 12px; font-size: 13px; border: 1px solid var(--border); }
    .fields-mini { display: flex; flex-wrap: wrap; gap: 6px; }
    .field-chip { background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 8px; padding: 5px 9px; font-size: 12px; display: flex; gap: 5px; align-items: center; }
    .sticky-panel { position: sticky; top: 82px; }
    .decision-form { display: flex; flex-direction: column; gap: 12px; }
    .decision-grid { display: flex; flex-direction: column; gap: 8px; }
    .decision-approve { width: 100%; padding: 10px 16px; }
    .decision-subrow { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .decision-subrow .btn { width: 100%; }
    .audit-scroll { max-height: 320px; overflow-y: auto; padding-right: 4px; }
    @media (max-width: 1140px) { .wb-layout, .split-pane { grid-template-columns: 1fr; } .sticky-panel { position: static; } }
    @media (max-width: 640px) { .evidence-strip { grid-template-columns: repeat(2, 1fr); } }
  `]
})
export class ReviewerWorkbenchComponent implements OnInit {
  private readonly api = inject(ClaimsApiService);
  private readonly fb = inject(FormBuilder);
  readonly roleService = inject(RoleService);
  private readonly toast = inject(ToastService);

  readonly queue = signal<ClaimSummary[]>([]);
  readonly selectedDetail = signal<ClaimDetail | null>(null);
  readonly activeDetailList = computed(() => {
    const d = this.selectedDetail();
    return d ? [d] : [];
  });
  readonly submitting = signal(false);
  readonly actionMessage = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly decisionForm = this.fb.group({
    notes: ['', [Validators.maxLength(1000)]],
    approvedAmountOverride: [null as number | null]
  });

  readonly statusBadgeClass = statusBadgeClass;
  readonly statusLabel = statusLabel;
  readonly severityClass = severityClass;
  readonly confidenceTier = confidenceTier;
  readonly computeLosDays = computeLosDays;
  readonly formatFieldName = formatFieldName;
  readonly formatFieldValue = formatFieldValue;
  readonly humanizeEnum = humanizeEnum;

  constructor() {
    effect(() => {
      if (this.roleService.canAdjudicate()) {
        this.decisionForm.enable({ emitEvent: false });
      } else {
        this.decisionForm.disable({ emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    this.loadQueue();
  }

  gaugeColor(conf: number | null | undefined): string {
    const tier = confidenceTier(conf);
    if (tier === 'high') return '#10B981';
    if (tier === 'mid') return '#F59E0B';
    return '#F43F5E';
  }

  loadQueue(): void {
    this.api.listClaims({ reviewQueueOnly: true }).subscribe({
      next: items => {
        this.queue.set(items);
        if (items.length > 0 && !this.selectedDetail()) {
          this.selectClaim(items[0].id);
        }
      }
    });
  }

  selectClaim(id: number): void {
    this.actionMessage.set(null);
    this.actionError.set(null);
    this.api.getClaim(id).subscribe({
      next: detail => {
        this.selectedDetail.set(detail);
        this.decisionForm.reset({ notes: '', approvedAmountOverride: null });
      }
    });
  }

  decide(decision: 'APPROVE' | 'QUERY_HOSPITAL' | 'REJECT'): void {
    if (!this.roleService.canAdjudicate()) {
      this.toast.show(
        'Adjudication Locked',
        'Switch to Insurer Adjudicator (Alt+1) to approve, query, or reject claims.',
        'amber'
      );
      return;
    }

    const c = this.selectedDetail();
    if (!c) return;
    const notes = (this.decisionForm.value.notes || '').trim();
    if ((decision === 'QUERY_HOSPITAL' || decision === 'REJECT') && !notes) {
      const msg = decision === 'QUERY_HOSPITAL'
        ? 'Please enter a query reason for the hospital.'
        : 'Please enter a rejection reason.';
      this.actionError.set(msg);
      this.toast.show('Reviewer Notes Required', msg, 'amber');
      return;
    }

    this.submitting.set(true);
    this.actionError.set(null);
    this.actionMessage.set(null);

    this.api.submitDecision(c.id, {
      decision,
      notes,
      approvedAmountOverride: this.decisionForm.value.approvedAmountOverride ?? null
    }).subscribe({
      next: updated => {
        this.selectedDetail.set(updated);
        this.submitting.set(false);
        const msg = `Decision ${decision} recorded for ${updated.claimNumber} (${updated.status}).`;
        this.actionMessage.set(msg);
        this.toast.show(
          decision === 'APPROVE'
            ? `Approved ${updated.claimNumber}`
            : decision === 'QUERY_HOSPITAL'
              ? `Queried Hospital · ${updated.claimNumber}`
              : `Rejected ${updated.claimNumber}`,
          msg,
          decision === 'APPROVE' ? 'emerald' : decision === 'QUERY_HOSPITAL' ? 'amber' : 'rose'
        );
        this.loadQueue();
      },
      error: err => {
        this.submitting.set(false);
        const msg = err?.error?.message || 'Decision failed.';
        this.actionError.set(msg);
        this.toast.show('Decision Failed', msg, 'rose');
      }
    });
  }
}
