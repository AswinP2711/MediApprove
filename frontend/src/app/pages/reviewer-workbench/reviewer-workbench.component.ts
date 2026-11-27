import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { ClaimDetail, ClaimSummary } from '../../models/claim.models';
import {
  computeLosDays,
  formatMoney,
  severityClass,
  statusBadgeClass,
  statusLabel
} from '../../shared/claim-format';

@Component({
  selector: 'app-reviewer-workbench',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="wb-header">
      <div>
        <h1>Reviewer-in-the-Loop Workbench</h1>
        <p class="muted">Adjudicate claims routed for low confidence (&lt;80%), policy/billing flags, or fast-track approval.</p>
      </div>
      <button class="btn" (click)="loadQueue()">Refresh Queue</button>
    </div>

    <div class="wb-layout">
      <!-- Left Queue Rail -->
      <aside class="card queue-rail">
        <h2 class="card-title">Review Queue ({{ queue().length }})</h2>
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
            <div class="small" style="margin-top: 4px; font-weight: 600;">{{ item.patientName }}</div>
            <div class="small muted">{{ item.diagnosis }}</div>
            <div class="small" style="margin-top: 5px; display: flex; justify-content: space-between;">
              <span class="mono">{{ item.claimedAmount | currency:(item.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span>
              <span>Conf: <strong>{{ ((item.overallConfidence || 0) * 100) | number:'1.0-0' }}%</strong></span>
            </div>
          </button>
        }
      </aside>

      <!-- Split Pane Right Workspace -->
      @if (selectedDetail(); as c) {
        <div class="split-pane">
          <!-- Evidence & Citations -->
          <div class="card">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 12px;">
              <div>
                <h2 style="margin: 0; font-size: 18px;">
                  <span class="mono">{{ c.claimNumber }}</span> — {{ c.patientName }}
                </h2>
                <div class="small muted">{{ c.hospitalName }} · Policy {{ c.policyNumber }}</div>
              </div>
              <a [routerLink]="['/claims', c.id]" class="btn btn-sm">Full Tracker ↗</a>
            </div>

            <div class="evidence-strip">
              <div><span class="small muted">Claimed</span><div><strong>{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</strong></div></div>
              <div><span class="small muted">Est. Covered</span><div style="color: var(--success);"><strong>{{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</strong></div></div>
              <div><span class="small muted">Patient Owed</span><div style="color: var(--orange);"><strong>{{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</strong></div></div>
              <div>
                <span class="small muted">Stay / Guideline</span>
                <div>
                  <strong>{{ computeLosDays(c.admissionDate, c.dischargeDate) }}d</strong>
                  @if (c.guideline) { / {{ c.guideline.expectedLosDays }}d }
                </div>
              </div>
            </div>

            <h3 style="font-size: 14px; margin: 16px 0 8px;">Rule Findings &amp; Exact Policy Citations</h3>
            @for (f of c.findings; track f.id) {
              <div class="finding-box">
                <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                  <span [class]="severityClass(f.severity)">{{ f.severity }}</span>
                  <strong>{{ f.title }}</strong>
                  <span class="small muted mono">({{ ((f.confidenceScore || 0) * 100) | number:'1.0-0' }}%)</span>
                </div>
                <div class="small" style="margin-top: 5px;">{{ f.explanation }}</div>
                @if (f.policyClauseCitation) {
                  <div class="quote-box">
                    <strong>{{ f.policyClauseCitation }}:</strong> “{{ f.quotedClauseText }}”
                  </div>
                }
              </div>
            }

            @if (c.extractedData?.fields?.length) {
              <h3 style="font-size: 14px; margin: 16px 0 8px;">Extracted Packet Fields</h3>
              <div class="fields-mini">
                @for (fld of c.extractedData!.fields; track fld.fieldName + fld.documentName) {
                  <div class="field-chip">
                    <span class="mono small muted">{{ fld.fieldName }}:</span>
                    <strong>{{ fld.value }}</strong>
                    <span class="small muted">({{ (fld.confidence * 100) | number:'1.0-0' }}%)</span>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Decision Controls & Audit Trail -->
          <div class="card">
            <h2 class="card-title">Adjudication Decision</h2>

            @if (actionMessage()) {
              <div class="alert alert-success">{{ actionMessage() }}</div>
            }
            @if (actionError()) {
              <div class="alert alert-danger">{{ actionError() }}</div>
            }

            <form [formGroup]="decisionForm" class="decision-form">
              <label class="small" style="font-weight: 700;">
                Approved Amount Override (optional, INR / ₹)
                <input class="input" type="number" step="0.01" formControlName="approvedAmountOverride" placeholder="Leave blank to use AI/rule estimate (₹)" style="margin-top: 4px;" />
              </label>

              <label class="small" style="font-weight: 700;">
                Reviewer Notes / Query Reason
                <textarea class="textarea" rows="3" formControlName="notes" placeholder="Required when querying hospital or rejecting claim..." style="margin-top: 4px;"></textarea>
              </label>

              <div class="decision-buttons">
                <button type="button" class="btn btn-success" [disabled]="submitting()" (click)="decide('APPROVE')">
                  ✓ Approve Cashless
                </button>
                <button type="button" class="btn btn-warning" [disabled]="submitting()" (click)="decide('QUERY_HOSPITAL')">
                  ? Query Hospital
                </button>
                <button type="button" class="btn btn-danger" [disabled]="submitting()" (click)="decide('REJECT')">
                  ✕ Reject Claim
                </button>
              </div>
            </form>

            <h3 style="font-size: 14px; margin: 20px 0 10px;">Immutable Audit Trail</h3>
            <div class="audit-scroll">
              @for (log of c.auditLogs; track log.id) {
                <div class="audit-row">
                  <div style="display: flex; justify-content: space-between;">
                    <strong class="small">{{ log.action }}</strong>
                    <span class="small muted mono">{{ log.timestamp | date:'short' }}</span>
                  </div>
                  <div class="small muted">{{ log.actor }} · {{ log.previousStatus }} → {{ log.newStatus }}</div>
                  <div class="small">{{ log.notes }}</div>
                </div>
              }
            </div>
          </div>
        </div>
      } @else {
        <div class="card"><p class="muted">Select a claim from the review queue to inspect evidence and record a decision.</p></div>
      }
    </div>
  `,
  styles: [`
    .wb-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
    .wb-header h1 { margin: 0; font-size: 22px; font-weight: 800; }
    .wb-header p { margin: 4px 0 0; font-size: 14px; }
    .wb-layout { display: grid; grid-template-columns: 290px 1fr; gap: 16px; align-items: start; }
    .queue-rail { padding: 14px; }
    .queue-item { width: 100%; text-align: left; background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; cursor: pointer; font-family: inherit; }
    .queue-item.active { border-color: var(--primary); background: #f0fdfa; }
    .split-pane { display: grid; grid-template-columns: 1.2fr 0.9fr; gap: 16px; align-items: start; }
    .evidence-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 10px; background: var(--surface-subtle); border-radius: 8px; font-size: 13px; }
    .finding-box { border: 1px solid var(--border); border-radius: 8px; padding: 10px; margin-bottom: 8px; }
    .quote-box { margin-top: 6px; padding: 6px 8px; background: var(--surface-subtle); border-left: 3px solid var(--primary); font-size: 12px; color: var(--text-muted); }
    .fields-mini { display: flex; flex-wrap: wrap; gap: 6px; }
    .field-chip { background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 4px 8px; font-size: 12px; display: flex; gap: 5px; }
    .decision-form { display: flex; flex-direction: column; gap: 12px; }
    .decision-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
    .audit-scroll { max-height: 300px; overflow-y: auto; }
    .audit-row { padding: 8px 0; border-bottom: 1px solid var(--border); }
    @media (max-width: 1080px) { .wb-layout, .split-pane { grid-template-columns: 1fr; } }
  `]
})
export class ReviewerWorkbenchComponent implements OnInit {
  private readonly api = inject(ClaimsApiService);
  private readonly fb = inject(FormBuilder);

  readonly queue = signal<ClaimSummary[]>([]);
  readonly selectedDetail = signal<ClaimDetail | null>(null);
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
  readonly formatMoney = formatMoney;
  readonly computeLosDays = computeLosDays;

  ngOnInit(): void {
    this.loadQueue();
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
    const c = this.selectedDetail();
    if (!c) return;
    const notes = (this.decisionForm.value.notes || '').trim();
    if ((decision === 'QUERY_HOSPITAL' || decision === 'REJECT') && !notes) {
      this.actionError.set(
        decision === 'QUERY_HOSPITAL'
          ? 'Please enter a query reason for the hospital.'
          : 'Please enter a rejection reason.'
      );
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
        this.actionMessage.set(`Decision ${decision} recorded for ${updated.claimNumber} (${updated.status}).`);
        this.loadQueue();
      },
      error: err => {
        this.submitting.set(false);
        this.actionError.set(err?.error?.message || 'Decision failed.');
      }
    });
  }
}
