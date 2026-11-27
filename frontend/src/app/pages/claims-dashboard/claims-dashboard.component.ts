import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { ClaimOwner, ClaimStatus, ClaimSummary } from '../../models/claim.models';
import {
  confidenceTier,
  formatMoney,
  ownerLabel,
  statusBadgeClass,
  statusLabel
} from '../../shared/claim-format';

@Component({
  selector: 'app-claims-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="dash-header">
      <div>
        <h1>Cashless Claims Queue</h1>
        <p class="muted">Real-time AI extraction, policy clause verification, billing audit, and ownership tracking.</p>
      </div>
      <div class="header-actions">
        <a routerLink="/reviewer" class="btn">Open Reviewer Workbench</a>
        <a routerLink="/upload" class="btn btn-primary">+ Upload Claim Packet</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Claims</div>
        <div class="kpi-value">{{ claims().length }}</div>
        <div class="kpi-sub">Active cashless episodes</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Under Review</div>
        <div class="kpi-value">{{ underReviewCount() }}</div>
        <div class="kpi-sub">Flagged or &lt;80% confidence</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Needs Hospital Info</div>
        <div class="kpi-value">{{ needsInfoCount() }}</div>
        <div class="kpi-sub">Awaiting missing paperwork</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Fast-Track / Approved</div>
        <div class="kpi-value">{{ readyOrApprovedCount() }}</div>
        <div class="kpi-sub">Clean or settled claims</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Flagged Leakage Saved</div>
        <div class="kpi-value">{{ totalDeductions() | currency:'INR':'symbol':'1.0-2':'en-IN' }}</div>
        <div class="kpi-sub">Non-payable / anomalies caught</div>
      </div>
    </div>

    <div class="card">
      <div class="filter-bar">
        <div class="pill-group">
          <button class="pill" [class.active]="statusFilter() === ''" (click)="setStatus('')">All</button>
          <button class="pill" [class.active]="statusFilter() === 'SUBMITTED'" (click)="setStatus('SUBMITTED')">Fast-Track Ready</button>
          <button class="pill" [class.active]="statusFilter() === 'UNDER_REVIEW'" (click)="setStatus('UNDER_REVIEW')">Under Review</button>
          <button class="pill" [class.active]="statusFilter() === 'NEEDS_INFO'" (click)="setStatus('NEEDS_INFO')">Needs Info</button>
          <button class="pill" [class.active]="statusFilter() === 'APPROVED'" (click)="setStatus('APPROVED')">Approved</button>
          <button class="pill" [class.active]="statusFilter() === 'REJECTED'" (click)="setStatus('REJECTED')">Rejected</button>
        </div>

        <div class="filter-controls">
          <select class="select" [ngModel]="ownerFilter()" (ngModelChange)="ownerFilter.set($event)" style="width: 185px;">
            <option value="">All Owners</option>
            <option value="HOSPITAL">Hospital</option>
            <option value="INSURER_REVIEWER">Insurer Reviewer</option>
            <option value="AI_COPILOT">AI Copilot</option>
            <option value="PATIENT">Patient / Settled</option>
          </select>
          <input
            class="input"
            type="search"
            placeholder="Search claim #, patient, policy, diagnosis..."
            [ngModel]="searchText()"
            (ngModelChange)="searchText.set($event)"
            style="width: 280px;"
          />
          <button class="btn" (click)="loadClaims()">Refresh</button>
        </div>
      </div>

      @if (loading()) {
        <p class="muted" style="padding: 20px 0;">Loading claims queue...</p>
      } @else if (error()) {
        <div class="alert alert-danger">{{ error() }}</div>
      } @else if (filteredClaims().length === 0) {
        <p class="muted" style="padding: 20px 0;">No claims match the current filters.</p>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Claim</th>
                <th>Patient &amp; Policy</th>
                <th>Hospital &amp; Diagnosis</th>
                <th>Amounts</th>
                <th>Confidence</th>
                <th>Status &amp; Owner</th>
                <th>Pending Action / Delay</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of filteredClaims(); track c.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/claims', c.id]" class="claim-link mono">{{ c.claimNumber }}</a>
                    <div class="small muted">{{ c.admissionDate }} → {{ c.dischargeDate }}</div>
                  </td>
                  <td>
                    <strong>{{ c.patientName || 'Unknown' }}</strong>
                    <div class="small muted mono">{{ c.policyNumber || '—' }}</div>
                  </td>
                  <td>
                    <div>{{ c.hospitalName || '—' }}</div>
                    <div class="small muted">{{ c.diagnosis || c.procedureCode }}</div>
                    <span class="badge badge-neutral" style="margin-top: 4px;">
                      {{ c.networkStatus === 'IN_NETWORK' ? 'In-Network' : 'Out-of-Network' }}
                    </span>
                  </td>
                  <td>
                    <div><strong>{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</strong> <span class="small muted">claimed</span></div>
                    <div class="small" style="color: var(--success);">Est. covered: {{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</div>
                    <div class="small" style="color: var(--orange);">Patient owed: {{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-2':'en-IN' }}</div>
                  </td>
                  <td>
                    <div class="confidence-meter">
                      <div class="confidence-track">
                        <div
                          class="confidence-fill"
                          [class]="confidenceTier(c.overallConfidence)"
                          [style.width.%]="(c.overallConfidence || 0) * 100"
                        ></div>
                      </div>
                      <span class="mono small">{{ ((c.overallConfidence || 0) * 100) | number:'1.0-0' }}%</span>
                    </div>
                    <div class="small muted" style="margin-top: 4px;">
                      {{ c.findingCount }} findings
                      @if (c.criticalFindingCount > 0) {
                        <span style="color: var(--danger); font-weight: 700;">({{ c.criticalFindingCount }} critical)</span>
                      }
                    </div>
                  </td>
                  <td>
                    <span [class]="statusBadgeClass(c.status)">{{ statusLabel(c.status) }}</span>
                    <div class="small muted" style="margin-top: 5px;">Owner: <strong>{{ ownerLabel(c.currentOwner) }}</strong></div>
                  </td>
                  <td style="max-width: 260px;">
                    <div>{{ c.pendingAction || '—' }}</div>
                    @if (c.delayReason) {
                      <div class="small" style="color: var(--warning); margin-top: 3px;">⚠ {{ c.delayReason }}</div>
                    }
                  </td>
                  <td>
                    <a [routerLink]="['/claims', c.id]" class="btn btn-sm">Inspect</a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [`
    .dash-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
    .dash-header h1 { margin: 0; font-size: 24px; font-weight: 800; }
    .dash-header p { margin: 4px 0 0; font-size: 14px; }
    .header-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .filter-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
    .pill-group { display: flex; gap: 6px; flex-wrap: wrap; }
    .pill { border: 1px solid var(--border-strong); background: var(--surface-subtle); padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; color: var(--text-muted); }
    .pill.active { background: var(--primary); border-color: var(--primary); color: #fff; }
    .filter-controls { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .table-wrap { overflow-x: auto; }
    .claim-link { font-weight: 700; color: var(--primary); text-decoration: none; font-size: 14px; }
    .claim-link:hover { text-decoration: underline; }
  `]
})
export class ClaimsDashboardComponent implements OnInit {
  private readonly api = inject(ClaimsApiService);

  readonly claims = signal<ClaimSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly statusFilter = signal<string>('');
  readonly ownerFilter = signal<string>('');
  readonly searchText = signal<string>('');

  readonly filteredClaims = computed(() => {
    const status = this.statusFilter();
    const owner = this.ownerFilter();
    const q = this.searchText().trim().toLowerCase();
    return this.claims().filter(c => {
      if (status && c.status !== status) return false;
      if (owner && c.currentOwner !== owner) return false;
      if (q) {
        const hay = `${c.claimNumber} ${c.patientName} ${c.policyNumber} ${c.hospitalName} ${c.diagnosis}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly underReviewCount = computed(() => this.claims().filter(c => c.status === 'UNDER_REVIEW').length);
  readonly needsInfoCount = computed(() => this.claims().filter(c => c.status === 'NEEDS_INFO').length);
  readonly readyOrApprovedCount = computed(() =>
    this.claims().filter(c => c.status === 'APPROVED' || c.status === 'SUBMITTED').length
  );
  readonly totalDeductions = computed(() =>
    this.claims().reduce((acc, c) => acc + Math.max(0, (c.claimedAmount || 0) - (c.approvedEstimateAmount || 0)), 0)
  );

  readonly statusBadgeClass = statusBadgeClass;
  readonly statusLabel = statusLabel;
  readonly ownerLabel = ownerLabel;
  readonly confidenceTier = confidenceTier;
  readonly formatMoney = formatMoney;

  ngOnInit(): void {
    this.loadClaims();
  }

  setStatus(status: ClaimStatus | ''): void {
    this.statusFilter.set(status);
  }

  loadClaims(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listClaims().subscribe({
      next: data => {
        this.claims.set(data);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err?.error?.message || 'Unable to connect to backend API on port 8080.');
        this.loading.set(false);
      }
    });
  }
}
