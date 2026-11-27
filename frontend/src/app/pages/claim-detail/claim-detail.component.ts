import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { RoleService } from '../../services/role.service';
import { ToastService } from '../../services/toast.service';
import {
  ClaimDetail,
  ClaimDocument,
  DocumentType,
  NetworkStatus,
  UpdateExtractedFieldsRequest
} from '../../models/claim.models';
import {
  computeLosDays,
  confidenceTier,
  formatFieldName,
  formatFieldValue,
  humanizeEnum,
  ownerLabel,
  severityClass,
  statusBadgeClass,
  statusLabel
} from '../../shared/claim-format';

@Component({
  selector: 'app-claim-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    @if (loading()) {
      <div class="card"><p class="muted">Loading claim details...</p></div>
    } @else if (error() && !claim()) {
      <div class="alert alert-danger">{{ error() }}</div>
    } @else if (claim(); as c) {
      <div class="view-enter">
        @if (error()) {
          <div class="alert alert-danger" style="display: flex; justify-content: space-between; align-items: center;">
            <span>{{ error() }}</span>
            <button class="btn btn-sm" (click)="error.set(null)">Dismiss</button>
          </div>
        }
        @if (notice()) {
          <div class="alert alert-success" style="display: flex; justify-content: space-between; align-items: center;">
            <span>{{ notice() }}</span>
            <button class="btn btn-sm" (click)="notice.set(null)">Dismiss</button>
          </div>
        }

        <!-- Header + Signature Persona Switcher -->
        <div class="page-header">
          <div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <h1 class="mono">{{ c.claimNumber }}</h1>
              <span [class]="statusBadgeClass(c.status)">{{ statusLabel(c.status) }}</span>
              <span class="net-chip" [class.out]="c.networkStatus === 'OUT_OF_NETWORK'" style="margin-top: 0;">
                <i class="net-dot"></i>
                {{ c.networkStatus === 'IN_NETWORK' ? 'In-Network Cashless' : 'Out-of-Network (20% Co-pay)' }}
              </span>
            </div>
            <p class="muted">
              <strong>{{ c.patientName || 'Pending Extraction' }}</strong> · Policy <span class="mono">{{ c.policyNumber || '—' }}</span> · {{ c.hospitalName || '—' }}
            </p>
          </div>

          <div class="detail-controls-bar">
            <div class="persona-switch" role="tablist" aria-label="View persona">
              <button
                type="button"
                class="persona-btn"
                [class.active]="persona() === 'ops'"
                (click)="persona.set('ops')"
              >
                <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/>
                  <path d="M9 9v.01"/><path d="M9 12v.01"/><path d="M9 15v.01"/>
                </svg>
                <span>Hospital / Insurer Ops</span>
              </button>
              <button
                type="button"
                class="persona-btn"
                [class.active]="persona() === 'patient'"
                (click)="persona.set('patient')"
              >
                <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="6" y="2" width="12" height="20" rx="2.5"/>
                  <path d="M12 18h.01"/>
                </svg>
                <span>Patient &amp; Family View</span>
              </button>
            </div>

            <div class="header-actions" style="margin-left: auto;">
              @if (persona() === 'ops') {
                <button class="btn" [disabled]="busy()" (click)="reEvaluate()">
                  {{ busy() ? 'Running Audit...' : 'Re-run AI & Rules' }}
                </button>
              }
              @if (roleService.canAccessReviewerWorkbench()) {
                <a routerLink="/reviewer" class="btn btn-primary">Review in Workbench</a>
              }
              <a routerLink="/claims" class="btn">← Queue</a>
            </div>
          </div>
        </div>

        <!-- PATIENT & FAMILY FRIENDLY CARE PASS VIEW -->
        @if (persona() === 'patient') {
          <div class="patient-pass-shell view-enter">
            <div class="patient-pass-card">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
                <div>
                  <div class="small" style="color: #99F6E4; font-weight: 600;">CASHLESS CARE PASS · {{ c.claimNumber }}</div>
                  <h2 style="margin: 4px 0 2px; font-size: 22px; color: #fff;">{{ c.patientName || 'Patient' }}</h2>
                  <div class="small" style="color: #CBD5E1;">{{ c.hospitalName || 'Hospital Admission' }} · Policy <span class="mono">{{ c.policyNumber || '—' }}</span></div>
                </div>
                <span [class]="statusBadgeClass(c.status)" style="font-size: 12px; padding: 5px 12px;">{{ statusLabel(c.status) }}</span>
              </div>

              <div class="pass-grid">
                <div class="pass-tile">
                  <div class="small" style="color: #99F6E4; font-weight: 600;">Who has your file right now</div>
                  <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">{{ patientOwnerText(c) }}</div>
                </div>
                <div class="pass-tile">
                  <div class="small" style="color: #99F6E4; font-weight: 600;">Estimated Hospital Approval Step</div>
                  <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">Step {{ activeStageNumber(c.status) }} of 4 — {{ activeStageLabel(c.status) }}</div>
                </div>
              </div>

              <!-- Visual Coverage Breakdown inside Care Pass -->
              <div class="pass-tile" style="margin-top: 14px;">
                <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px;">
                  <span class="small" style="color: #99F6E4; font-weight: 600;">What Insurance Covers vs. What You Pay</span>
                  <span class="small mono" style="color: #CBD5E1;">Total Hospital Bill: {{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</span>
                </div>
                <div class="coverage-bar" style="background: rgba(255,255,255,0.16); margin: 10px 0 12px;">
                  <div class="cov-seg-approved" [style.width.%]="coveragePct().covered"></div>
                  <div class="cov-seg-owed" [style.width.%]="coveragePct().owed"></div>
                </div>
                <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 14px;">
                  <div>
                    <div class="small" style="color: #A7F3D0;">Estimated Covered by Insurer</div>
                    <div class="fin-num num-tabular" style="font-size: 24px; color: #34D399;">
                      {{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}
                    </div>
                  </div>
                  <div style="text-align: right;">
                    <div class="small" style="color: #FECDD3;">Estimated Patient Responsibility</div>
                    <div class="fin-num num-tabular" style="font-size: 24px; color: #FBBF24;">
                      {{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="card" style="margin-bottom: 16px;">
              <h3 class="card-title">Exact Next Step &amp; Plain-Language Update</h3>
              <p style="margin: 0 0 12px; font-size: 14.5px; line-height: 1.65;">{{ c.plainLanguageSummary }}</p>
              <div class="bottleneck-banner" [class.hold]="c.status === 'NEEDS_INFO'" [class.warn]="c.status === 'UNDER_REVIEW'" [class.ok]="c.status === 'APPROVED' || c.status === 'SUBMITTED'">
                <div>
                  <strong>What happens next:</strong> {{ c.pendingAction || 'Your cashless claim is being processed.' }}
                </div>
                @if (c.status === 'NEEDS_INFO') {
                  <label class="btn btn-primary btn-sm" style="cursor: pointer;">
                    Upload Requested Bill / Doc
                    <input type="file" multiple (change)="uploadAdditionalDocs($event)" hidden accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
                  </label>
                }
              </div>
            </div>
          </div>
        } @else {
          <!-- HOSPITAL / INSURER OPS VIEW -->
          <div class="view-enter">
          <!-- Animated 4-Stage Journey Stepper & Bottleneck Banner -->
          <div class="card" style="margin-bottom: 18px;">
            <div class="journey-track">
              @for (step of journeySteps(); track step.label; let idx = $index) {
                <div class="journey-node" [class.done]="step.done" [class.current]="step.current">
                  <div class="node-circle">
                    @if (step.done) {
                      <svg style="width: 15px; height: 15px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 6 9 17l-5-5"/>
                      </svg>
                    } @else {
                      <span>{{ idx + 1 }}</span>
                    }
                  </div>
                  <div style="min-width: 0;">
                    <div style="font-size: 13px; font-weight: 700;">{{ step.label }}</div>
                    <div class="small muted">{{ step.sub }}</div>
                  </div>
                </div>
              }
            </div>

            <div class="bottleneck-banner" [class.hold]="c.status === 'NEEDS_INFO' || c.status === 'REJECTED'" [class.warn]="c.status === 'UNDER_REVIEW'" [class.ok]="c.status === 'SUBMITTED' || c.status === 'APPROVED'">
              <div>
                <strong>Current Owner:</strong> {{ ownerLabel(c.currentOwner) }}
                <span style="margin: 0 8px; opacity: 0.45;">|</span>
                <strong>Pending Action:</strong> {{ c.pendingAction || 'None' }}
                @if (c.delayReason) {
                  <div class="small" style="margin-top: 3px;"><strong>Bottleneck / Hold Reason:</strong> {{ c.delayReason }}</div>
                }
              </div>
              @if (c.status === 'NEEDS_INFO') {
                <label class="btn btn-primary btn-sm" [class.hospital-cta-focus]="roleService.isHospitalDesk()" style="cursor: pointer;">
                  Upload Missing Document
                  <input type="file" multiple (change)="uploadAdditionalDocs($event)" hidden accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
                </label>
              }
            </div>
          </div>

          <!-- Plain-Language Update + LOS Gauge & Stacked Financial Breakdown -->
          <div class="grid-2" style="margin-bottom: 18px;">
            <div class="card">
              <h2 class="card-title">
                <span>Clinical Summary &amp; LOS Benchmark</span>
                <span class="conf-pill" [class]="'conf-' + confidenceTier(c.overallConfidence)">
                  <span class="mono">{{ ((c.overallConfidence || 0) * 100) | number:'1.0-0' }}% AI Confidence</span>
                </span>
              </h2>
              <p style="margin: 0 0 14px; font-size: 13.5px; line-height: 1.6;">
                {{ c.plainLanguageSummary }}
              </p>

              <div class="meta-grid">
                <div><span class="small muted">Diagnosis</span><div><strong>{{ c.diagnosis || '—' }}</strong></div></div>
                <div><span class="small muted">Procedure Code</span><div class="mono"><strong>{{ c.procedureCode || '—' }}</strong></div></div>
                <div><span class="small muted">Admission → Discharge</span><div class="mono">{{ c.admissionDate || '—' }} → {{ c.dischargeDate || '—' }}</div></div>
                <div>
                  <span class="small muted">Hospital Stay</span>
                  <div>
                    <strong>{{ actualLosDays() ?? '—' }} day(s)</strong>
                    @if (c.guideline) {
                      <span class="small muted"> · Max Package {{ c.guideline.maxPackageAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</span>
                    }
                  </div>
                </div>
              </div>

              <!-- LOS Visual Benchmark Gauge -->
              @if (losGauge(); as lg) {
                <div class="los-gauge">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span class="small" style="font-weight: 700;">LOS Guideline Bar · Actual Stay vs. Benchmark Days</span>
                    <span class="badge" [class]="lg.overDays > 0 ? 'badge-warning' : 'badge-success'">
                      {{ lg.actual }}d actual vs {{ lg.expected }}d benchmark
                    </span>
                  </div>
                  <div class="los-track" style="height: 12px;" aria-label="Length of stay comparison">
                    <div class="los-fill-ok" [style.width.%]="lg.okPct"></div>
                    @if (lg.overPct > 0) {
                      <div class="los-fill-over" [style.width.%]="lg.overPct"></div>
                    }
                  </div>
                  <div style="display: flex; justify-content: space-between;" class="small muted">
                    <span>Expected benchmark: {{ lg.expected }} day(s)</span>
                    @if (lg.overDays > 0) {
                      <span style="color: var(--rose-text); font-weight: 600;">+{{ lg.overDays }} day(s) beyond benchmark</span>
                    } @else {
                      <span style="color: var(--emerald-text); font-weight: 600;">Within clinical benchmark</span>
                    }
                  </div>
                </div>
              }
            </div>

            <div class="card">
              <h2 class="card-title">
                <span>Financial Coverage Breakdown</span>
                <span class="badge badge-neutral">INR (₹)</span>
              </h2>
              <div class="fin-hero">
                <div>
                  <div class="small muted">Total Claimed</div>
                  <div class="fin-num num-tabular">{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</div>
                </div>
                <div>
                  <div class="small muted">Est. Covered</div>
                  <div class="fin-num num-tabular" style="color: var(--emerald-text);">{{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</div>
                </div>
                <div>
                  <div class="small muted">Patient Owed</div>
                  <div class="fin-num num-tabular" style="color: var(--orange);">{{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</div>
                </div>
              </div>

              <!-- Stacked Coverage Proportion Bar -->
              <div class="coverage-bar" role="img" aria-label="Covered vs patient responsibility proportion">
                <div class="cov-seg-approved" [style.width.%]="coveragePct().covered" title="Estimated Covered"></div>
                <div class="cov-seg-owed" [style.width.%]="coveragePct().owed" title="Deductions / Patient Responsibility"></div>
              </div>

              @if (c.financialBreakdown; as fb) {
                <div class="deduction-list">
                  @for (row of nonZeroDeductions(); track row.label) {
                    <div class="ded-row flagged">
                      <span>{{ row.label }}</span>
                      <span class="mono" style="color: var(--rose-text); font-weight: 700;">-{{ row.amount | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span>
                    </div>
                  }
                  @if (nonZeroDeductions().length === 0) {
                    <div class="small" style="color: var(--emerald-text); font-weight: 600; padding: 4px 0;">
                      No policy deductions or sub-limit excesses applied.
                    </div>
                  }
                  @if (zeroDeductions().length > 0) {
                    <button type="button" class="toggle-zero-btn" (click)="showZeroDeductions.set(!showZeroDeductions())">
                      {{ showZeroDeductions() ? 'Hide' : 'Show' }} {{ zeroDeductions().length }} passed policy check(s) (₹0 deducted)
                    </button>
                    @if (showZeroDeductions()) {
                      @for (row of zeroDeductions(); track row.label) {
                        <div class="ded-row muted">
                          <span>{{ row.label }}</span>
                          <span class="mono">₹0.00</span>
                        </div>
                      }
                    }
                  }
                </div>
              }
            </div>
          </div>

          <!-- Policy & Audit Rule Findings (Evidence Cards) -->
          <div class="card" style="margin-bottom: 18px;">
            <h2 class="card-title">Policy Coverage, Billing Audit &amp; LOS Findings ({{ c.findings.length }})</h2>
            @for (f of c.findings; track f.id) {
              <div class="evidence-card" [class]="'sev-' + f.severity">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span [class]="severityClass(f.severity)">{{ f.severity === 'INFO' ? 'Verified' : humanizeEnum(f.severity) }}</span>
                    <span class="badge badge-neutral">{{ humanizeEnum(f.category) }}</span>
                    <strong>{{ f.title }}</strong>
                  </div>
                  <span class="mono small muted">Confidence {{ ((f.confidenceScore || 0) * 100) | number:'1.0-0' }}%</span>
                </div>
                <p style="margin: 8px 0 0; font-size: 13px;">{{ f.explanation }}</p>
                @if (f.policyClauseCitation) {
                  <div class="clause-quote">
                    <strong>{{ f.policyClauseCitation }}:</strong> “{{ f.quotedClauseText }}”
                  </div>
                }
              </div>
            }
          </div>

          <!-- Extracted Fields & Itemized Bill Audit (Fixed-Layout Zero-Overflow Split) -->
          <div class="grid-2" style="margin-bottom: 18px;">
            <div class="card audit-split-card">
              <h2 class="card-title card-title-single">
                <span class="card-title-text">Extracted Fields &amp; Source Snippets</span>
                @if (!isTerminal()) {
                  <button class="btn btn-sm" style="flex-shrink: 0; white-space: nowrap;" [disabled]="busy()" (click)="toggleEditFields()">
                    {{ editingFields() ? 'Cancel Edit' : 'Edit Extracted Fields' }}
                  </button>
                } @else {
                  <span class="badge badge-neutral" style="flex-shrink: 0;">Locked ({{ statusLabel(c.status) }})</span>
                }
              </h2>

              @if (editingFields()) {
                <form class="edit-form" (ngSubmit)="saveEditedFields()">
                  <div class="edit-grid">
                    <label class="field-ctl">
                      <span>Patient Name</span>
                      <input class="input" type="text" [(ngModel)]="editForm.patientName" name="patientName" />
                    </label>
                    <label class="field-ctl">
                      <span>Policy Number</span>
                      <input class="input mono" type="text" [(ngModel)]="editForm.policyNumber" name="policyNumber" />
                    </label>
                    <label class="field-ctl">
                      <span>Hospital Name</span>
                      <input class="input" type="text" [(ngModel)]="editForm.hospitalName" name="hospitalName" />
                    </label>
                    <label class="field-ctl">
                      <span>Network Status</span>
                      <select class="select" [(ngModel)]="editForm.networkStatus" name="networkStatus">
                        <option value="IN_NETWORK">IN_NETWORK</option>
                        <option value="OUT_OF_NETWORK">OUT_OF_NETWORK</option>
                      </select>
                    </label>
                    <label class="field-ctl">
                      <span>Diagnosis</span>
                      <input class="input" type="text" [(ngModel)]="editForm.diagnosis" name="diagnosis" />
                    </label>
                    <label class="field-ctl">
                      <span>Procedure Code</span>
                      <input class="input mono" type="text" [(ngModel)]="editForm.procedureCode" name="procedureCode" placeholder="e.g. PROC-APP-04" />
                    </label>
                    <label class="field-ctl">
                      <span>Admission Date</span>
                      <input class="input" type="date" [(ngModel)]="editForm.admissionDate" name="admissionDate" />
                    </label>
                    <label class="field-ctl">
                      <span>Discharge Date</span>
                      <input class="input" type="date" [(ngModel)]="editForm.dischargeDate" name="dischargeDate" />
                    </label>
                    <label class="field-ctl">
                      <span>Claimed Amount (₹)</span>
                      <input class="input mono" type="number" step="0.01" min="0" [(ngModel)]="editForm.claimedAmount" name="claimedAmount" />
                    </label>
                    <label class="field-ctl">
                      <span>Room Rate / Day (₹)</span>
                      <input class="input mono" type="number" step="0.01" min="0" [(ngModel)]="editForm.roomRatePerDay" name="roomRatePerDay" />
                    </label>
                    <label class="field-ctl">
                      <span>Policy Tenure (Months)</span>
                      <input class="input mono" type="number" step="1" min="0" [(ngModel)]="editForm.policyAgeMonths" name="policyAgeMonths" />
                    </label>
                  </div>

                  <div style="display: flex; gap: 16px; flex-wrap: wrap; margin: 10px 0 12px; font-size: 13px;">
                    <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                      <input type="checkbox" [(ngModel)]="editForm.preExistingMentioned" name="preExistingMentioned" />
                      Pre-existing condition noted
                    </label>
                    <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                      <input type="checkbox" [(ngModel)]="editForm.complicationJustification" name="complicationJustification" />
                      Clinical complication justifies extended stay
                    </label>
                  </div>

                  <div style="display: flex; gap: 8px; justify-content: flex-end;">
                    <button type="button" class="btn btn-sm" [disabled]="busy()" (click)="editingFields.set(false)">Cancel</button>
                    <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy()">
                      {{ busy() ? 'Saving & Re-evaluating...' : 'Save & Re-evaluate' }}
                    </button>
                  </div>
                </form>
              }

              @if (c.extractedData?.fields?.length) {
                <div class="table-container">
                  <table class="data-table fixed-table fields-table">
                    <colgroup>
                      <col style="width: 22%;" />
                      <col style="width: 25%;" />
                      <col style="width: 16%;" />
                      <col style="width: 37%;" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>Extracted Value</th>
                        <th class="col-center">Confidence</th>
                        <th>Source Snippet</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (fld of c.extractedData!.fields; track fld.fieldName + fld.documentName + $index) {
                        <tr>
                          <td class="small wrap-cell"><strong>{{ formatFieldName(fld.fieldName) }}</strong></td>
                          <td class="wrap-cell num-tabular">{{ formatFieldValue(fld.fieldName, fld.value, c.currency || 'INR') }}</td>
                          <td class="col-center nowrap-cell">
                            <span class="badge" [class]="confidenceTier(fld.confidence) === 'high' ? 'badge-success' : confidenceTier(fld.confidence) === 'mid' ? 'badge-warning' : 'badge-danger'">
                              {{ (fld.confidence * 100) | number:'1.0-0' }}%
                            </span>
                          </td>
                          <td class="small muted mono wrap-cell">{{ fld.sourceSnippet }} ({{ fld.documentName }})</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="muted small">No per-field snippets extracted.</p>
              }
            </div>

            <div class="card audit-split-card">
              <h2 class="card-title card-title-single">
                <span class="card-title-text">Itemized Bill Line Audit</span>
              </h2>
              @if (c.financialBreakdown?.auditedLineItems?.length) {
                <div class="table-container">
                  <table class="data-table fixed-table bill-table">
                    <colgroup>
                      <col style="width: 35%;" />
                      <col style="width: 22%;" />
                      <col style="width: 20%;" />
                      <col style="width: 23%;" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Code / Item</th>
                        <th class="col-center">Cat</th>
                        <th class="col-right">Amount</th>
                        <th class="col-right">Audit Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (line of c.financialBreakdown!.auditedLineItems; track $index) {
                        <tr>
                          <td class="wrap-cell">
                            <div class="item-title"><strong>{{ line.description }}</strong></div>
                            <div class="small muted mono wrap-cell">{{ line.code }} · {{ line.serviceDate || '—' }}</div>
                          </td>
                          <td class="col-center nowrap-cell"><span class="badge badge-neutral">{{ humanizeEnum(line.category) }}</span></td>
                          <td class="mono col-right nowrap-cell">{{ line.amount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</td>
                          <td class="col-right">
                            @if (!line.payable) {
                              <span class="badge badge-danger">Deducted</span>
                              <div class="small wrap-cell" style="color: var(--danger); margin-top: 3px;">{{ line.deductionReason }}</div>
                            } @else if (line.deductionReason) {
                              <span class="badge badge-warning">Capped</span>
                              <div class="small wrap-cell" style="color: var(--warning); margin-top: 3px;">{{ line.deductionReason }}</div>
                            } @else {
                              <span class="badge badge-success">Payable</span>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="muted small">No itemized bill lines submitted yet.</p>
              }
            </div>
          </div>

          <!-- Uploaded Documents & Vertical Connected Audit Trail -->
          <div class="grid-2">
            <div class="card">
              <h2 class="card-title card-title-single">
                <span class="card-title-text">Uploaded Packet Documents ({{ c.documents.length }})</span>
                @if (!isTerminal()) {
                  <div class="doc-upload-bar">
                    <select class="select" style="width: 160px; padding: 5px 9px; font-size: 12px;" [(ngModel)]="newDocType" name="newDocType">
                      @for (dt of docTypes; track dt) {
                        <option [value]="dt">{{ humanizeEnum(dt) }}</option>
                      }
                    </select>
                    <label class="btn btn-primary btn-sm" [class.hospital-cta-focus]="roleService.isHospitalDesk()" style="cursor: pointer; flex-shrink: 0;">
                      + Upload Document
                      <input type="file" (change)="addDocument($event)" hidden [disabled]="busy()" accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
                    </label>
                  </div>
                } @else {
                  <span class="badge badge-neutral">Locked ({{ statusLabel(c.status) }})</span>
                }
              </h2>

              @if (c.documents.length) {
                <div class="doc-list">
                  @for (doc of c.documents; track doc.id) {
                    <div class="doc-row" [class.active]="selectedDoc()?.id === doc.id">
                      <div class="doc-main" (click)="selectedDoc.set(doc)">
                        <span class="badge badge-info">{{ humanizeEnum(doc.docType) }}</span>
                        <span class="mono small wrap-cell" style="font-weight: 600;">{{ doc.fileName }}</span>
                        <span class="badge" [class]="confidenceTier(doc.extractionConfidence) === 'high' ? 'badge-success' : confidenceTier(doc.extractionConfidence) === 'mid' ? 'badge-warning' : 'badge-danger'">
                          {{ ((doc.extractionConfidence || 0) * 100) | number:'1.0-0' }}%
                        </span>
                      </div>

                      @if (!isTerminal()) {
                        <div class="doc-actions">
                          <label class="btn btn-sm" style="cursor: pointer;" title="Replace this document">
                            Replace
                            <input type="file" (change)="replaceDocument(doc, $event)" hidden [disabled]="busy()" accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
                          </label>
                          @if (confirmDeleteDocId() === doc.id) {
                            <button type="button" class="btn btn-danger btn-sm" [disabled]="busy()" (click)="confirmDeleteDocument(doc)">
                              Confirm Delete
                            </button>
                            <button type="button" class="btn btn-sm" [disabled]="busy()" (click)="confirmDeleteDocId.set(null)">
                              Cancel
                            </button>
                          } @else {
                            <button type="button" class="btn btn-sm" style="color: var(--rose-text); border-color: #FDA4AF;" [disabled]="busy()" (click)="confirmDeleteDocId.set(doc.id)">
                              Delete
                            </button>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              } @else {
                <p class="muted small">No documents attached to this claim yet.</p>
              }

              @if (selectedDoc(); as doc) {
                <div class="doc-viewer">
                  <div class="doc-viewer-bar">
                    <div class="doc-viewer-file">
                      <svg style="width: 15px; height: 15px; color: #5EEAD4; flex-shrink: 0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>
                      </svg>
                      <span class="mono wrap-cell">{{ doc.fileName }}</span>
                      <span class="badge" style="background: rgba(255,255,255,0.1); color: #CBD5E1; font-size: 10px;">{{ humanizeEnum(doc.docType) }}</span>
                    </div>
                    <span class="ocr-tag">
                      <svg style="width: 12px; height: 12px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                        <path d="M20 6 9 17l-5-5"/>
                      </svg>
                      OCR Verified · {{ ((doc.extractionConfidence || 0) * 100) | number:'1.0-0' }}%
                    </span>
                  </div>
                  <pre class="doc-viewer-body">{{ doc.extractedText || '[No raw text]' }}</pre>
                </div>
              }
            </div>

            <div class="card">
              <h2 class="card-title">Immutable Audit Timeline ({{ c.auditLogs.length }})</h2>
              <div class="audit-timeline">
                @for (entry of c.auditLogs; track entry.id) {
                  <div class="tl-item">
                    <span class="tl-dot" [class]="'actor-' + entry.actor">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="4"/>
                      </svg>
                    </span>
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                      <strong style="font-size: 13px;">{{ humanizeEnum(entry.action) }}</strong>
                      <span class="small muted mono">{{ entry.timestamp | date:'short' }}</span>
                    </div>
                    <div class="small muted" style="margin-top: 2px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span>{{ humanizeEnum(entry.actor) }}</span>
                      <span class="badge badge-neutral" style="font-size: 10px; padding: 1px 7px;">{{ humanizeEnum(entry.previousStatus) }} → {{ humanizeEnum(entry.newStatus) }}</span>
                    </div>
                    <div class="small" style="margin-top: 4px;">{{ entry.notes }}</div>
                  </div>
                }
              </div>
            </div>
          </div>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    .meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 13px; }
    .fin-hero { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding: 12px 14px; background: var(--surface-subtle); border-radius: 12px; }
    .fin-num { font-size: 18px; font-weight: 800; margin-top: 2px; }
    .deduction-list { display: flex; flex-direction: column; gap: 7px; font-size: 13px; }
    .ded-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 6px; border-bottom: 1px dashed var(--border); }
    .toggle-zero-btn { align-self: flex-start; border: none; background: transparent; padding: 4px 0; color: var(--primary-hover); font-size: 12px; font-weight: 600; cursor: pointer; }
    .toggle-zero-btn:hover { text-decoration: underline; }
    .edit-form { padding: 14px; background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 14px; }
    .edit-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .field-ctl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-muted); min-width: 0; }
    .audit-split-card { min-width: 0; display: flex; flex-direction: column; }
    .card-title-single { flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 12px; }
    .card-title-text { min-width: 0; overflow-wrap: break-word; }
    .item-title { min-width: 0; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35; }
    .doc-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
    .doc-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-subtle); flex-wrap: wrap; }
    .doc-row.active { border-color: var(--primary); background: #F0FDFA; }
    .doc-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; cursor: pointer; flex: 1; min-width: 0; }
    .doc-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .doc-upload-bar { display: inline-flex; align-items: center; gap: 8px; flex-wrap: nowrap; flex-shrink: 0; }
    .detail-controls-bar { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; width: 100%; margin-top: 10px; }
    @media (max-width: 640px) { .edit-grid, .fin-hero { grid-template-columns: 1fr; } .card-title-single, .doc-upload-bar { flex-wrap: wrap; } }
  `]
})
export class ClaimDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ClaimsApiService);
  readonly roleService = inject(RoleService);
  private readonly toast = inject(ToastService);

  readonly claim = signal<ClaimDetail | null>(null);
  readonly selectedDoc = signal<ClaimDocument | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly persona = signal<'ops' | 'patient'>(this.roleService.isPatient() ? 'patient' : 'ops');
  readonly showZeroDeductions = signal(false);
  readonly confirmDeleteDocId = signal<number | null>(null);
  readonly editingFields = signal(false);

  constructor() {
    effect(() => {
      this.persona.set(this.roleService.isPatient() ? 'patient' : 'ops');
    });
  }
  newDocType: DocumentType = 'FINAL_BILL';
  readonly docTypes: DocumentType[] = [
    'DISCHARGE_SUMMARY',
    'FINAL_BILL',
    'POLICY',
    'PRESCRIPTION',
    'DIAGNOSTIC_REPORT'
  ];

  editForm: {
    patientName: string;
    policyNumber: string;
    hospitalName: string;
    networkStatus: NetworkStatus;
    diagnosis: string;
    procedureCode: string;
    admissionDate: string;
    dischargeDate: string;
    claimedAmount: number | null;
    roomRatePerDay: number | null;
    policyAgeMonths: number | null;
    preExistingMentioned: boolean;
    complicationJustification: boolean;
  } = {
    patientName: '',
    policyNumber: '',
    hospitalName: '',
    networkStatus: 'IN_NETWORK',
    diagnosis: '',
    procedureCode: '',
    admissionDate: '',
    dischargeDate: '',
    claimedAmount: null,
    roomRatePerDay: null,
    policyAgeMonths: null,
    preExistingMentioned: false,
    complicationJustification: false
  };

  readonly isTerminal = computed(() => {
    const s = this.claim()?.status;
    return s === 'APPROVED' || s === 'REJECTED';
  });

  readonly actualLosDays = computed(() => {
    const c = this.claim();
    return c ? computeLosDays(c.admissionDate, c.dischargeDate) : null;
  });

  readonly losGauge = computed(() => {
    const c = this.claim();
    const actual = this.actualLosDays();
    const expected = c?.guideline?.expectedLosDays;
    if (!actual || !expected) return null;
    const maxScale = Math.max(actual, expected);
    const overDays = Math.max(0, actual - expected);
    const okPct = Math.round((Math.min(actual, expected) / maxScale) * 100);
    const overPct = Math.max(0, Math.round((overDays / maxScale) * 100));
    return { actual, expected, overDays, okPct, overPct };
  });

  readonly coveragePct = computed(() => {
    const c = this.claim();
    const claimed = Number(c?.claimedAmount || 0);
    if (claimed <= 0) return { covered: 0, owed: 0 };
    const covered = Math.min(100, Math.max(0, Math.round((Number(c?.approvedEstimateAmount || 0) / claimed) * 100)));
    return { covered, owed: Math.max(0, 100 - covered) };
  });

  readonly deductionRows = computed(() => {
    const fb = this.claim()?.financialBreakdown;
    if (!fb) return [];
    return [
      { label: 'Non-Payable Consumables (Clause 5.1)', amount: Number(fb.nonPayableConsumablesDeduction || 0) },
      { label: 'Room / ICU Rent Sub-limit Excess (Clause 3.4/3.5)', amount: Number(fb.roomRentExcessDeduction || 0) },
      { label: 'Duplicate Billing Charges', amount: Number(fb.duplicateChargeDeduction || 0) },
      { label: 'Policy Exclusion / Waiting Period', amount: Number(fb.exclusionOrLimitDeduction || 0) },
      { label: 'Out-of-Network Co-Pay (Clause 5.4)', amount: Number(fb.outOfNetworkCoPay || 0) }
    ];
  });

  readonly nonZeroDeductions = computed(() => this.deductionRows().filter(r => r.amount > 0));
  readonly zeroDeductions = computed(() => this.deductionRows().filter(r => r.amount <= 0));

  readonly journeySteps = computed(() => {
    const c = this.claim();
    if (!c) return [];
    const settled = c.status === 'APPROVED' || c.status === 'REJECTED';
    return [
      { label: 'Packet Submitted', sub: `${c.documents.length} document(s)`, done: true, current: false },
      { label: 'AI Extraction & Rules', sub: `${Math.round((c.overallConfidence || 0) * 100)}% confidence`, done: true, current: false },
      {
        label: c.status === 'NEEDS_INFO' ? 'Hospital Info Needed' : 'Insurer Adjudication',
        sub: ownerLabel(c.currentOwner),
        done: settled,
        current: !settled
      },
      {
        label: c.status === 'REJECTED' ? 'Rejected' : 'Cashless Settled',
        sub: settled ? statusLabel(c.status) : 'Awaiting decision',
        done: settled,
        current: settled
      }
    ];
  });

  readonly statusBadgeClass = statusBadgeClass;
  readonly statusLabel = statusLabel;
  readonly ownerLabel = ownerLabel;
  readonly severityClass = severityClass;
  readonly confidenceTier = confidenceTier;
  readonly humanizeEnum = humanizeEnum;
  readonly formatFieldName = formatFieldName;
  readonly formatFieldValue = formatFieldValue;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.load(id);
  }

  patientOwnerText(c: ClaimDetail): string {
    if (c.currentOwner === 'HOSPITAL') return 'Hospital Billing Desk (awaiting requested paperwork)';
    if (c.currentOwner === 'INSURER_REVIEWER') return 'Medical Insurer Reviewer (verifying coverage)';
    if (c.currentOwner === 'PATIENT') return 'Settled — Authorization sent to hospital & family';
    return 'MediApproveAI Automated Desk';
  }

  activeStageNumber(status: string): number {
    if (status === 'APPROVED' || status === 'REJECTED') return 4;
    if (status === 'NEEDS_INFO' || status === 'UNDER_REVIEW') return 3;
    return 3;
  }

  activeStageLabel(status: string): string {
    if (status === 'APPROVED') return 'Cashless Approved';
    if (status === 'REJECTED') return 'Claim Declined';
    if (status === 'NEEDS_INFO') return 'Waiting on Hospital Document';
    if (status === 'UNDER_REVIEW') return 'Insurer Verification';
    return 'Final Sign-off';
  }

  load(id: number): void {
    this.loading.set(true);
    this.api.getClaim(id).subscribe({
      next: detail => {
        this.applyClaimUpdate(detail);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message || 'Failed to load claim.');
        this.loading.set(false);
      }
    });
  }

  reEvaluate(): void {
    const c = this.claim();
    if (!c) return;
    this.startAction();
    this.api.evaluateClaim(c.id).subscribe({
      next: updated => {
        this.applyClaimUpdate(updated, 'Claim re-evaluated with latest documents and rules.');
      },
      error: err => this.failAction(err, 'Evaluation failed.')
    });
  }

  uploadAdditionalDocs(event: Event): void {
    const c = this.claim();
    const input = event.target as HTMLInputElement;
    if (!c || !input.files?.length) return;
    this.startAction();
    const items = Array.from(input.files).map(file => ({
      file,
      docType: (file.name.toLowerCase().includes('bill') ? 'FINAL_BILL' : 'DISCHARGE_SUMMARY') as DocumentType
    }));
    input.value = '';
    this.api.addOrReplaceDocuments(c.id, items).subscribe({
      next: updated => {
        this.applyClaimUpdate(updated, 'Missing document(s) uploaded and claim re-evaluated.');
        this.selectedDoc.set(updated.documents[updated.documents.length - 1] ?? null);
      },
      error: err => this.failAction(err, 'Document upload failed.')
    });
  }

  addDocument(event: Event): void {
    const c = this.claim();
    const input = event.target as HTMLInputElement;
    if (!c || !input.files?.length) return;
    const file = input.files[0];
    input.value = '';
    this.startAction();
    this.api.addOrReplaceDocuments(c.id, [{ file, docType: this.newDocType }]).subscribe({
      next: updated => {
        this.applyClaimUpdate(updated, `Added ${file.name} (${this.newDocType}) and re-evaluated claim.`);
        this.selectedDoc.set(updated.documents[updated.documents.length - 1] ?? null);
      },
      error: err => this.failAction(err, 'Document upload failed.')
    });
  }

  replaceDocument(doc: ClaimDocument, event: Event): void {
    const c = this.claim();
    const input = event.target as HTMLInputElement;
    if (!c || !input.files?.length) return;
    const file = input.files[0];
    input.value = '';
    this.startAction();
    this.api.addOrReplaceDocuments(c.id, [{ file, docType: doc.docType }], doc.id).subscribe({
      next: updated => {
        this.applyClaimUpdate(updated, `Replaced ${doc.fileName} with ${file.name} and re-evaluated claim.`);
        this.selectedDoc.set(updated.documents[updated.documents.length - 1] ?? null);
      },
      error: err => this.failAction(err, 'Document replacement failed.')
    });
  }

  confirmDeleteDocument(doc: ClaimDocument): void {
    const c = this.claim();
    if (!c) return;
    this.startAction();
    this.api.deleteDocument(c.id, doc.id).subscribe({
      next: updated => {
        this.confirmDeleteDocId.set(null);
        this.applyClaimUpdate(updated, `Deleted ${doc.fileName} and re-evaluated claim.`);
      },
      error: err => {
        this.confirmDeleteDocId.set(null);
        this.failAction(err, 'Failed to delete document.');
      }
    });
  }

  toggleEditFields(): void {
    const next = !this.editingFields();
    this.editingFields.set(next);
    if (next) {
      this.syncEditForm();
    }
  }

  saveEditedFields(): void {
    const c = this.claim();
    if (!c) return;
    const payload: UpdateExtractedFieldsRequest = {
      patientName: this.editForm.patientName.trim() || null,
      policyNumber: this.editForm.policyNumber.trim() || null,
      hospitalName: this.editForm.hospitalName.trim() || null,
      networkStatus: this.editForm.networkStatus,
      diagnosis: this.editForm.diagnosis.trim() || null,
      procedureCode: this.editForm.procedureCode.trim() || null,
      admissionDate: this.editForm.admissionDate || null,
      dischargeDate: this.editForm.dischargeDate || null,
      claimedAmount: this.editForm.claimedAmount,
      roomRatePerDay: this.editForm.roomRatePerDay,
      policyAgeMonths: this.editForm.policyAgeMonths,
      preExistingMentioned: this.editForm.preExistingMentioned,
      complicationJustification: this.editForm.complicationJustification
    };
    this.startAction();
    this.api.updateExtractedFields(c.id, payload).subscribe({
      next: updated => {
        this.editingFields.set(false);
        this.applyClaimUpdate(updated, 'Extracted fields saved and claim re-evaluated.');
      },
      error: err => this.failAction(err, 'Failed to update extracted fields.')
    });
  }

  private syncEditForm(): void {
    const c = this.claim();
    if (!c) return;
    const ex = c.extractedData;
    this.editForm = {
      patientName: c.patientName || ex?.patientName || '',
      policyNumber: c.policyNumber || ex?.policyNumber || '',
      hospitalName: c.hospitalName || ex?.hospitalName || '',
      networkStatus: c.networkStatus || ex?.networkStatus || 'IN_NETWORK',
      diagnosis: c.diagnosis || ex?.diagnosis || '',
      procedureCode: c.procedureCode || ex?.procedureCode || '',
      admissionDate: c.admissionDate || ex?.admissionDate || '',
      dischargeDate: c.dischargeDate || ex?.dischargeDate || '',
      claimedAmount: c.claimedAmount ?? ex?.claimedAmount ?? null,
      roomRatePerDay: ex?.roomRatePerDay ?? null,
      policyAgeMonths: ex?.policyAgeMonths ?? null,
      preExistingMentioned: Boolean(ex?.preExistingMentioned),
      complicationJustification: Boolean(ex?.complicationJustification)
    };
  }

  private applyClaimUpdate(detail: ClaimDetail, noticeText?: string): void {
    this.claim.set(detail);
    const currentSelId = this.selectedDoc()?.id;
    const matching = currentSelId != null ? detail.documents.find(d => d.id === currentSelId) : undefined;
    this.selectedDoc.set(matching ?? detail.documents[0] ?? null);
    this.busy.set(false);
    this.error.set(null);
    if (noticeText) {
      this.notice.set(noticeText);
      this.toast.show(`Updated ${detail.claimNumber}`, noticeText, 'emerald');
    }
  }

  private startAction(): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
  }

  private failAction(err: any, fallback: string): void {
    const msg = err?.error?.message || fallback;
    this.error.set(msg);
    this.busy.set(false);
    this.toast.show('Action Failed', msg, 'rose');
  }
}
