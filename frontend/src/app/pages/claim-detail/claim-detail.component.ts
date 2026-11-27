import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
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
  formatMoney,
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

      <div class="detail-top">
        <div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <h1 class="mono" style="margin: 0; font-size: 24px;">{{ c.claimNumber }}</h1>
            <span [class]="statusBadgeClass(c.status)">{{ statusLabel(c.status) }}</span>
            <span class="badge badge-neutral">{{ c.networkStatus === 'IN_NETWORK' ? 'In-Network' : 'Out-of-Network' }}</span>
          </div>
          <p class="muted" style="margin: 5px 0 0;">
            <strong>{{ c.patientName || 'Pending Extraction' }}</strong> · Policy <span class="mono">{{ c.policyNumber || '—' }}</span> · {{ c.hospitalName || '—' }}
          </p>
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button class="btn" [disabled]="busy()" (click)="reEvaluate()">
            {{ busy() ? 'Running Audit...' : 'Re-run AI & Rules Audit' }}
          </button>
          <a routerLink="/reviewer" class="btn btn-primary">Review in Workbench</a>
          <a routerLink="/claims" class="btn">← Queue</a>
        </div>
      </div>

      <!-- Journey Stepper & Ownership Banner -->
      <div class="card" style="margin-bottom: 16px;">
        <div class="stepper">
          @for (step of journeySteps(); track step.label; let idx = $index) {
            <div class="step" [class.done]="step.done" [class.current]="step.current">
              <div class="step-dot">{{ step.done ? '✓' : idx + 1 }}</div>
              <div>
                <div class="step-label">{{ step.label }}</div>
                <div class="small muted">{{ step.sub }}</div>
              </div>
            </div>
          }
        </div>

        <div class="owner-banner" [class.warn]="c.status === 'NEEDS_INFO' || c.status === 'UNDER_REVIEW'">
          <div>
            <strong>Current Owner:</strong> {{ ownerLabel(c.currentOwner) }}
            <span style="margin: 0 8px;">|</span>
            <strong>Pending Action:</strong> {{ c.pendingAction || 'None' }}
          </div>
          @if (c.delayReason) {
            <div class="small" style="margin-top: 4px; color: var(--warning);">
              <strong>Delay / Hold Reason:</strong> {{ c.delayReason }}
            </div>
          }
        </div>
      </div>

      <!-- Plain-Language Patient & Hospital Update + Financial Breakdown -->
      <div class="grid-2" style="margin-bottom: 16px;">
        <div class="card">
          <h2 class="card-title">
            Plain-Language Claim Update
            <span class="confidence-meter">
              <span class="small muted">Overall AI Confidence</span>
              <span class="mono small" style="font-weight: 700;">{{ ((c.overallConfidence || 0) * 100) | number:'1.0-0' }}%</span>
            </span>
          </h2>
          <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.6;">
            {{ c.plainLanguageSummary }}
          </p>

          <div class="meta-grid">
            <div><span class="small muted">Diagnosis</span><div><strong>{{ c.diagnosis || '—' }}</strong></div></div>
            <div><span class="small muted">Procedure Code</span><div class="mono"><strong>{{ c.procedureCode || '—' }}</strong></div></div>
            <div><span class="small muted">Stay Dates</span><div>{{ c.admissionDate || '—' }} → {{ c.dischargeDate || '—' }}</div></div>
            <div>
              <span class="small muted">Length of Stay vs. Guideline</span>
              <div>
                <strong>{{ actualLosDays() ?? '—' }} day(s)</strong>
                @if (c.guideline) {
                  <span class="small muted"> (Expected: {{ c.guideline.expectedLosDays }}d)</span>
                }
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">Financial Breakdown</h2>
          <div class="fin-hero">
            <div>
              <div class="small muted">Total Claimed</div>
              <div class="fin-num">{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</div>
            </div>
            <div>
              <div class="small muted">Est. Covered</div>
              <div class="fin-num" style="color: var(--success);">{{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</div>
            </div>
            <div>
              <div class="small muted">Patient Owed</div>
              <div class="fin-num" style="color: var(--orange);">{{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</div>
            </div>
          </div>

          @if (c.financialBreakdown; as fb) {
            <div class="deduction-list">
              <div class="ded-row"><span>Non-Payable Consumables (Clause 5.1)</span><span class="mono">-{{ fb.nonPayableConsumablesDeduction | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span></div>
              <div class="ded-row"><span>Room / ICU Rent Sub-limit Excess (Clause 3.4/3.5)</span><span class="mono">-{{ fb.roomRentExcessDeduction | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span></div>
              <div class="ded-row"><span>Duplicate Billing Charges</span><span class="mono">-{{ fb.duplicateChargeDeduction | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span></div>
              <div class="ded-row"><span>Policy Exclusion / Waiting Period</span><span class="mono">-{{ fb.exclusionOrLimitDeduction | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span></div>
              <div class="ded-row"><span>Out-of-Network Co-Pay (Clause 5.4)</span><span class="mono">-{{ fb.outOfNetworkCoPay | currency:(fb.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</span></div>
            </div>
          }
        </div>
      </div>

      <!-- Missing Docs Quick Upload Banner when NEEDS_INFO -->
      @if (c.status === 'NEEDS_INFO') {
        <div class="alert alert-warning" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div>
            <strong>Action Required by Hospital:</strong> Upload the missing document(s) (e.g., Itemized Final Bill or Discharge Summary) to resume automated adjudication.
          </div>
          <label class="btn btn-primary btn-sm" style="cursor: pointer;">
            Upload Missing Document
            <input type="file" multiple (change)="uploadAdditionalDocs($event)" hidden accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
          </label>
        </div>
      }

      <!-- Policy & Audit Rule Findings -->
      <div class="card" style="margin-bottom: 16px;">
        <h2 class="card-title">Policy Coverage, Billing Audit &amp; LOS Findings ({{ c.findings.length }})</h2>
        @for (f of c.findings; track f.id) {
          <div class="finding-card">
            <div class="finding-head">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span [class]="severityClass(f.severity)">{{ f.severity }}</span>
                <span class="badge badge-neutral">{{ f.category }}</span>
                <strong>{{ f.title }}</strong>
              </div>
              <span class="mono small muted">Confidence {{ ((f.confidenceScore || 0) * 100) | number:'1.0-0' }}%</span>
            </div>
            <p style="margin: 8px 0 6px; font-size: 13px;">{{ f.explanation }}</p>
            @if (f.policyClauseCitation) {
              <div class="clause-quote">
                <strong>{{ f.policyClauseCitation }}:</strong> “{{ f.quotedClauseText }}”
              </div>
            }
          </div>
        }
      </div>

      <!-- Extracted Fields & Itemized Bill Audit -->
      <div class="grid-2" style="margin-bottom: 16px;">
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
                      <td class="mono small wrap-cell"><strong>{{ fld.fieldName }}</strong></td>
                      <td class="wrap-cell">{{ fld.value }}</td>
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
                      <td class="col-center nowrap-cell"><span class="badge badge-neutral">{{ line.category }}</span></td>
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

      <!-- Uploaded Documents & Chronological Audit Trail -->
      <div class="grid-2">
        <div class="card">
          <h2 class="card-title">
            <span>Uploaded Packet Documents ({{ c.documents.length }})</span>
            @if (!isTerminal()) {
              <div style="display: flex; gap: 6px; align-items: center;">
                <select class="select" style="width: auto; padding: 4px 8px; font-size: 12px;" [(ngModel)]="newDocType" name="newDocType">
                  @for (dt of docTypes; track dt) {
                    <option [value]="dt">{{ dt }}</option>
                  }
                </select>
                <label class="btn btn-primary btn-sm" style="cursor: pointer;">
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
                    <span class="badge badge-info">{{ doc.docType }}</span>
                    <span class="mono small" style="font-weight: 600; word-break: break-all;">{{ doc.fileName }}</span>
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
                        <button type="button" class="btn btn-sm" style="color: var(--danger); border-color: #fca5a5;" [disabled]="busy()" (click)="confirmDeleteDocId.set(doc.id)">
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
            <div class="small muted mono" style="margin: 10px 0 6px;">Preview: {{ doc.fileName }}</div>
            <pre class="doc-preview">{{ doc.extractedText || '[No raw text]' }}</pre>
          }
        </div>

        <div class="card">
          <h2 class="card-title">Immutable Audit Trail ({{ c.auditLogs.length }})</h2>
          @for (entry of c.auditLogs; track entry.id) {
            <div class="audit-item">
              <div style="display: flex; justify-content: space-between; gap: 8px;">
                <strong>{{ entry.action }}</strong>
                <span class="small muted mono">{{ entry.timestamp | date:'short' }}</span>
              </div>
              <div class="small muted">
                Actor: <strong>{{ entry.actor }}</strong> · {{ entry.previousStatus }} → <strong>{{ entry.newStatus }}</strong>
              </div>
              <div class="small" style="margin-top: 3px;">{{ entry.notes }}</div>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .detail-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; margin-bottom: 18px; flex-wrap: wrap; }
    .stepper { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 14px; }
    .step { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-subtle); }
    .step.done { border-color: #86efac; background: #f0fdf4; }
    .step.current { border-color: var(--primary); background: #f0fdfa; }
    .step-dot { width: 26px; height: 26px; border-radius: 999px; background: #cbd5e1; color: #fff; font-weight: 800; font-size: 12px; display: grid; place-items: center; flex-shrink: 0; }
    .step.done .step-dot { background: var(--success); }
    .step.current .step-dot { background: var(--primary); }
    .step-label { font-size: 13px; font-weight: 700; }
    .owner-banner { padding: 12px 14px; border-radius: 10px; background: var(--surface-subtle); border: 1px solid var(--border); font-size: 13px; }
    .owner-banner.warn { background: #fffbeb; border-color: #fcd34d; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding-top: 10px; border-top: 1px solid var(--border); font-size: 13px; }
    .fin-hero { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 12px; background: var(--surface-subtle); border-radius: 10px; margin-bottom: 12px; }
    .fin-num { font-size: 18px; font-weight: 800; margin-top: 2px; }
    .deduction-list { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
    .ded-row { display: flex; justify-content: space-between; padding-bottom: 5px; border-bottom: 1px dashed var(--border); }
    .finding-card { padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; margin-bottom: 10px; }
    .finding-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .clause-quote { font-size: 12px; background: var(--surface-subtle); border-left: 3px solid var(--primary); padding: 8px 10px; border-radius: 0 6px 6px 0; color: var(--text-muted); }
    .edit-form { padding: 14px; background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 14px; }
    .edit-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .field-ctl { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--text-muted); min-width: 0; }
    .audit-split-card { min-width: 0; display: flex; flex-direction: column; }
    .card-title-single { flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 12px; }
    .card-title-text { min-width: 0; overflow-wrap: break-word; }
    .table-container { width: 100%; min-width: 0; overflow-x: auto; }
    .fixed-table { table-layout: fixed; width: 100%; border-collapse: collapse; }
    .fixed-table th, .fixed-table td { vertical-align: middle; padding: 10px 6px; }
    .fixed-table th:first-child, .fixed-table td:first-child { padding-left: 10px; }
    .fixed-table th:last-child, .fixed-table td:last-child { padding-right: 10px; }
    .wrap-cell { min-width: 0; overflow-wrap: anywhere; word-break: break-word; }
    .item-title { min-width: 0; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35; }
    .nowrap-cell { white-space: nowrap; }
    .fixed-table th.col-center, .fixed-table td.col-center { text-align: center; }
    .fixed-table th.col-right, .fixed-table td.col-right { text-align: right; font-variant-numeric: tabular-nums; }
    @media (max-width: 640px) { .edit-grid { grid-template-columns: 1fr; } .card-title-single { flex-wrap: wrap; } }
    .doc-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
    .doc-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-subtle); flex-wrap: wrap; }
    .doc-row.active { border-color: var(--primary); background: #f0fdfa; }
    .doc-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; cursor: pointer; flex: 1; }
    .doc-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .doc-preview { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 8px; font-size: 12px; max-height: 280px; overflow: auto; white-space: pre-wrap; margin: 0; }
    .audit-item { padding: 9px 0; border-bottom: 1px solid var(--border); }
  `]
})
export class ClaimDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ClaimsApiService);

  readonly claim = signal<ClaimDetail | null>(null);
  readonly selectedDoc = signal<ClaimDocument | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly confirmDeleteDocId = signal<number | null>(null);
  readonly editingFields = signal(false);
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
  readonly formatMoney = formatMoney;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.load(id);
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
    }
  }

  private startAction(): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
  }

  private failAction(err: any, fallback: string): void {
    this.error.set(err?.error?.message || fallback);
    this.busy.set(false);
  }
}
