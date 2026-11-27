import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { RoleService } from '../../services/role.service';
import { ToastService } from '../../services/toast.service';
import { ClaimStatus, ClaimSummary } from '../../models/claim.models';
import {
  avatarToneClass,
  confidenceTier,
  ownerLabel,
  patientInitials,
  statusBadgeClass,
  statusLabel
} from '../../shared/claim-format';

@Component({
  selector: 'app-claims-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <h1>Cashless Claims Queue</h1>
          <p class="muted">Real-time AI extraction, IRDAI-aligned policy clause audit, and bottleneck ownership tracking.</p>
        </div>
        <div class="header-actions">
          @if (roleService.canAccessReviewerWorkbench()) {
            <a routerLink="/reviewer" class="btn">
              <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 11l3 3L22 4"/>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
              <span>{{ roleService.isHospitalDesk() ? 'Workbench (Read-Only)' : 'Open Reviewer Workbench' }}</span>
            </a>
          } @else {
            <button type="button" class="btn" (click)="notifyPatientWorkbenchLocked()">
              <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
              <span>Reviewer Workbench</span>
            </button>
          }
          <a
            routerLink="/upload"
            class="btn btn-primary"
            [class.hospital-cta-focus]="roleService.isHospitalDesk()"
          >
            <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 5v14"/>
              <path d="M5 12h14"/>
            </svg>
            <span>Upload Claim Packet</span>
          </a>
        </div>
      </div>

      <!-- Executive KPI Bento Strip -->
      <div class="kpi-bento">
        <div class="kpi-card accent-slate">
          <div class="kpi-top">
            <span class="kpi-icon-box tone-slate">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <path d="M14 2v6h6"/>
                <path d="M16 13H8"/>
                <path d="M16 17H8"/>
              </svg>
            </span>
            <svg class="sparkline" viewBox="0 0 64 22" fill="none">
              <polyline points="2,18 14,14 26,16 38,9 50,11 62,4" stroke="#0D9488" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="kpi-label">Total Claims</div>
          <div class="kpi-value num-tabular">{{ animTotalClaims() }}</div>
          <div class="kpi-foot">Active cashless episodes</div>
        </div>

        <div class="kpi-card accent-amber">
          <div class="kpi-top">
            <span class="kpi-icon-box tone-amber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9"/>
                <path d="M12 8v4"/>
                <path d="M12 16h.01"/>
              </svg>
            </span>
            <span class="kpi-pill pill-amber">{{ pct(underReviewCount()) }}% of queue</span>
          </div>
          <div class="kpi-label">Under Review</div>
          <div class="kpi-value num-tabular">{{ animUnderReview() }}</div>
          <div class="kpi-foot">Flagged or &lt;80% confidence</div>
        </div>

        <div class="kpi-card accent-rose" [class.kpi-hospital-focus]="roleService.isHospitalDesk()">
          <div class="kpi-top">
            <span class="kpi-icon-box tone-rose">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <path d="M12 18v-6"/>
                <path d="M9 15h6"/>
              </svg>
            </span>
            <span class="kpi-pill pill-rose">{{ pct(needsInfoCount()) }}% waiting</span>
          </div>
          <div class="kpi-label">Needs Hospital Info</div>
          <div class="kpi-value num-tabular">{{ animNeedsInfo() }}</div>
          <div class="kpi-foot">{{ roleService.isHospitalDesk() ? 'Action: Upload missing docs' : 'Awaiting missing paperwork' }}</div>
        </div>

        <div class="kpi-card accent-emerald">
          <div class="kpi-top">
            <span class="kpi-icon-box tone-emerald">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <path d="m9 11 3 3L22 4"/>
              </svg>
            </span>
            <span class="kpi-pill pill-emerald">{{ pct(readyOrApprovedCount()) }}% clean</span>
          </div>
          <div class="kpi-label">Fast-Track / Approved</div>
          <div class="kpi-value num-tabular">{{ animReadyApproved() }}</div>
          <div class="kpi-foot">Clean or settled packets</div>
        </div>

        <div class="kpi-card kpi-hero-savings">
          <div class="kpi-top">
            <span class="kpi-icon-box tone-teal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2.5 4.5 5.8v5.7c0 5.1 3.2 9.4 7.5 10.5 4.3-1.1 7.5-5.4 7.5-10.5V5.8L12 2.5Z"/>
                <path d="m9.5 12 1.8 1.8 3.5-3.6"/>
              </svg>
            </span>
            <span class="kpi-pill pill-teal">Leakage Guard</span>
          </div>
          <div class="kpi-label">Flagged Leakage Saved</div>
          <div class="kpi-value kpi-hero-num num-tabular">{{ animTotalDeductions() | currency:'INR':'symbol':'1.0-0':'en-IN' }}</div>
          <div class="kpi-foot">Non-payables &amp; sub-limits caught</div>
        </div>
      </div>

      <!-- Main Queue Surface -->
      <div class="card">
        <!-- Queue Health & Stakeholder Ownership Bar -->
        @if (claims().length > 0) {
          <div class="ownership-panel">
            <div class="ownership-head">
              <div class="ownership-title">
                <svg class="icon-svg" style="color: var(--primary);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 3v18h18"/>
                  <path d="m19 9-5 5-4-4-3 3"/>
                </svg>
                <span>Queue Health &amp; Stakeholder Ownership</span>
              </div>
              <div class="ownership-legend">
                <span class="legend-item">
                  <i class="dot dot-amber"></i>
                  Insurer Reviewer <strong>{{ ownerStats().reviewer }}</strong> ({{ ownerStats().reviewerPct }}%)
                </span>
                <span class="legend-item">
                  <i class="dot dot-orange"></i>
                  Hospital Desk <strong>{{ ownerStats().hospital }}</strong> ({{ ownerStats().hospitalPct }}%)
                </span>
                <span class="legend-item">
                  <i class="dot dot-emerald"></i>
                  Fast-Track / Settled <strong>{{ ownerStats().clean }}</strong> ({{ ownerStats().cleanPct }}%)
                </span>
              </div>
            </div>
            <div class="seg-bar" role="img" aria-label="Queue ownership distribution">
              @if (ownerStats().reviewerPct > 0) {
                <div class="seg-fill seg-amber" [style.width.%]="ownerStats().reviewerPct" [title]="'Insurer Reviewer: ' + ownerStats().reviewer"></div>
              }
              @if (ownerStats().hospitalPct > 0) {
                <div class="seg-fill seg-orange" [style.width.%]="ownerStats().hospitalPct" [title]="'Hospital Desk: ' + ownerStats().hospital"></div>
              }
              @if (ownerStats().cleanPct > 0) {
                <div class="seg-fill seg-emerald" [style.width.%]="ownerStats().cleanPct" [title]="'Fast-Track / Settled: ' + ownerStats().clean"></div>
              }
            </div>
          </div>
        }

        <div class="filter-bar">
          <div class="pill-group">
            <button class="pill" [class.active]="statusFilter() === ''" (click)="setStatus('')">All ({{ claims().length }})</button>
            <button class="pill" [class.active]="statusFilter() === 'SUBMITTED'" (click)="setStatus('SUBMITTED')">Fast-Track Ready</button>
            <button class="pill" [class.active]="statusFilter() === 'UNDER_REVIEW'" (click)="setStatus('UNDER_REVIEW')">Under Review</button>
            <button class="pill" [class.active]="statusFilter() === 'NEEDS_INFO'" (click)="setStatus('NEEDS_INFO')">Needs Info</button>
            <button class="pill" [class.active]="statusFilter() === 'APPROVED'" (click)="setStatus('APPROVED')">Approved</button>
            <button class="pill" [class.active]="statusFilter() === 'REJECTED'" (click)="setStatus('REJECTED')">Rejected</button>
          </div>

          <div class="filter-controls">
            <select class="select owner-select" [ngModel]="ownerFilter()" (ngModelChange)="ownerFilter.set($event)" aria-label="Filter by current owner">
              <option value="">All Owners</option>
              <option value="HOSPITAL">Hospital Desk</option>
              <option value="INSURER_REVIEWER">Insurer Reviewer</option>
              <option value="AI_COPILOT">AI Copilot</option>
              <option value="PATIENT">Patient / Settled</option>
            </select>
            <div class="search-wrap">
              <svg class="search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/>
                <path d="m21 21-4.3-4.3"/>
              </svg>
              <input
                class="input search-input"
                type="search"
                placeholder="Search claim #, patient, policy..."
                aria-label="Search claims"
                [ngModel]="searchText()"
                (ngModelChange)="searchText.set($event)"
              />
            </div>
            <button class="btn refresh-btn" (click)="loadClaims()">
              <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
                <path d="M16 16h5v5"/>
              </svg>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        @if (loading()) {
          <div class="empty-state">
            <p class="muted">Loading cashless claims queue...</p>
          </div>
        } @else if (error()) {
          <div class="alert alert-danger">{{ error() }}</div>
        } @else if (filteredClaims().length === 0) {
          <div class="empty-state">
            <p class="muted" style="margin: 0 0 10px;">No claims match the current filters.</p>
            <button class="btn btn-sm" (click)="statusFilter.set(''); ownerFilter.set(''); searchText.set('')">Reset Filters</button>
          </div>
        } @else {
          <div class="table-container">
            <table class="data-table queue-table">
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Patient &amp; Policy</th>
                  <th>Hospital &amp; Diagnosis</th>
                  <th>Financials (INR)</th>
                  <th>AI Confidence</th>
                  <th>Status &amp; Owner</th>
                  <th>Bottleneck / Next Step</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (c of filteredClaims(); track c.id) {
                  <tr class="queue-row">
                    <td>
                      <a [routerLink]="['/claims', c.id]" class="claim-link mono">{{ c.claimNumber }}</a>
                      <div class="small muted mono">{{ c.admissionDate || '—' }} → {{ c.dischargeDate || '—' }}</div>
                    </td>
                    <td>
                      <div class="patient-cell">
                        <span class="avatar-circle" [class]="avatarToneClass(c.patientName)">
                          {{ patientInitials(c.patientName) }}
                        </span>
                        <div>
                          <div style="font-weight: 600; color: var(--text);">{{ c.patientName || 'Unknown' }}</div>
                          <div class="small muted mono">{{ c.policyNumber || '—' }}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style="font-weight: 500;">{{ c.hospitalName || '—' }}</div>
                      <div class="small muted">{{ c.diagnosis || c.procedureCode || 'Pending diagnosis' }}</div>
                      <span class="net-chip" [class.out]="c.networkStatus === 'OUT_OF_NETWORK'">
                        <i class="net-dot"></i>
                        {{ c.networkStatus === 'IN_NETWORK' ? 'In-Network' : 'Out-of-Network' }}
                      </span>
                    </td>
                    <td class="num-tabular">
                      <div class="mono" style="font-weight: 700;">{{ c.claimedAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }} <span class="small muted" style="font-family: var(--font-sans); font-weight: 500;">claimed</span></div>
                      <div class="small mono" style="color: var(--emerald-text);">Covered: {{ c.approvedEstimateAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</div>
                      <div class="small mono" style="color: var(--orange);">Owed: {{ c.patientPayableAmount | currency:(c.currency || 'INR'):'symbol':'1.0-0':'en-IN' }}</div>
                    </td>
                    <td>
                      <div class="conf-pill" [class]="'conf-' + confidenceTier(c.overallConfidence)">
                        <svg class="mini-ring" viewBox="0 0 24 24">
                          <circle class="ring-bg" cx="12" cy="12" r="9" />
                          <circle
                            class="ring-val"
                            cx="12"
                            cy="12"
                            r="9"
                            [attr.stroke-dasharray]="56.55"
                            [attr.stroke-dashoffset]="56.55 * (1 - (c.overallConfidence || 0))"
                          />
                        </svg>
                        <span class="mono">{{ ((c.overallConfidence || 0) * 100) | number:'1.0-0' }}%</span>
                      </div>
                      <div class="finding-counts">
                        <span class="small muted">{{ c.findingCount }} checks</span>
                        @if (c.criticalFindingCount > 0) {
                          <span class="badge badge-danger" style="padding: 1px 7px; font-size: 10px;">{{ c.criticalFindingCount }} critical</span>
                        } @else if (c.warningFindingCount > 0) {
                          <span class="badge badge-warning" style="padding: 1px 7px; font-size: 10px;">{{ c.warningFindingCount }} flag</span>
                        }
                      </div>
                    </td>
                    <td>
                      <span [class]="statusBadgeClass(c.status)">{{ statusLabel(c.status) }}</span>
                      <div class="small muted" style="margin-top: 5px;">Owner: <strong>{{ ownerLabel(c.currentOwner) }}</strong></div>
                    </td>
                    <td style="max-width: 265px;">
                      <div class="callout-chip" [class.warn]="c.status === 'UNDER_REVIEW'" [class.hold]="c.status === 'NEEDS_INFO'" [class.ok]="c.status === 'SUBMITTED' || c.status === 'APPROVED'">
                        @if (c.status === 'NEEDS_INFO') {
                          <svg class="chip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
                          </svg>
                        } @else if (c.status === 'UNDER_REVIEW' || c.status === 'REJECTED') {
                          <svg class="chip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                            <path d="M12 9v4"/><path d="M12 17h.01"/>
                          </svg>
                        } @else {
                          <svg class="chip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>
                          </svg>
                        }
                        <div class="callout-text">
                          <span class="callout-tag">{{ c.delayReason ? 'Bottleneck' : 'Next Step' }}</span>
                          <span>{{ c.delayReason || c.pendingAction || 'Ready' }}</span>
                        </div>
                      </div>
                    </td>
                    <td style="text-align: right;">
                      <a [routerLink]="['/claims', c.id]" class="btn btn-sm inspect-btn">
                        <span>Inspect</span>
                        <span class="arrow">→</span>
                      </a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .queue-table td, .queue-table th { white-space: normal; }
  `]
})
export class ClaimsDashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ClaimsApiService);
  readonly roleService = inject(RoleService);
  private readonly toast = inject(ToastService);

  private kpiAnimFrame: number | null = null;

  readonly claims = signal<ClaimSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly statusFilter = signal<string>('');
  readonly ownerFilter = signal<string>('');
  readonly searchText = signal<string>('');

  readonly animTotalClaims = signal(0);
  readonly animUnderReview = signal(0);
  readonly animNeedsInfo = signal(0);
  readonly animReadyApproved = signal(0);
  readonly animTotalDeductions = signal(0);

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

  readonly ownerStats = computed(() => {
    const all = this.claims();
    const total = Math.max(1, all.length);
    const hospital = all.filter(c => c.currentOwner === 'HOSPITAL').length;
    const reviewer = all.filter(c => c.currentOwner === 'INSURER_REVIEWER' && c.status === 'UNDER_REVIEW').length;
    const clean = Math.max(0, all.length - hospital - reviewer);
    return {
      reviewer,
      hospital,
      clean,
      reviewerPct: Math.round((reviewer / total) * 100),
      hospitalPct: Math.round((hospital / total) * 100),
      cleanPct: Math.max(0, 100 - Math.round((reviewer / total) * 100) - Math.round((hospital / total) * 100))
    };
  });

  readonly statusBadgeClass = statusBadgeClass;
  readonly statusLabel = statusLabel;
  readonly ownerLabel = ownerLabel;
  readonly confidenceTier = confidenceTier;
  readonly patientInitials = patientInitials;
  readonly avatarToneClass = avatarToneClass;

  ngOnInit(): void {
    this.loadClaims();
  }

  ngOnDestroy(): void {
    if (this.kpiAnimFrame !== null) {
      cancelAnimationFrame(this.kpiAnimFrame);
      this.kpiAnimFrame = null;
    }
  }

  notifyPatientWorkbenchLocked(): void {
    this.toast.show(
      'Reviewer Workbench Restricted',
      'Patient / Family mode shows plain-language tracking only. Switch to Insurer Adjudicator (Alt+1) to review.',
      'amber'
    );
  }

  pct(count: number): number {
    const total = this.claims().length;
    return total > 0 ? Math.round((count / total) * 100) : 0;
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
        this.animateKpis();
      },
      error: err => {
        this.error.set(err?.error?.message || 'Unable to connect to backend API on port 8080.');
        this.loading.set(false);
      }
    });
  }

  private animateKpis(): void {
    if (this.kpiAnimFrame !== null) {
      cancelAnimationFrame(this.kpiAnimFrame);
      this.kpiAnimFrame = null;
    }

    const targets = {
      total: this.claims().length,
      underReview: this.underReviewCount(),
      needsInfo: this.needsInfoCount(),
      ready: this.readyOrApprovedCount(),
      deductions: this.totalDeductions()
    };

    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced || typeof performance === 'undefined') {
      this.animTotalClaims.set(targets.total);
      this.animUnderReview.set(targets.underReview);
      this.animNeedsInfo.set(targets.needsInfo);
      this.animReadyApproved.set(targets.ready);
      this.animTotalDeductions.set(targets.deductions);
      return;
    }

    const duration = 550;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);

      this.animTotalClaims.set(Math.round(targets.total * eased));
      this.animUnderReview.set(Math.round(targets.underReview * eased));
      this.animNeedsInfo.set(Math.round(targets.needsInfo * eased));
      this.animReadyApproved.set(Math.round(targets.ready * eased));
      this.animTotalDeductions.set(Math.round(targets.deductions * eased));

      if (progress < 1) {
        this.kpiAnimFrame = requestAnimationFrame(tick);
      } else {
        this.kpiAnimFrame = null;
      }
    };

    this.kpiAnimFrame = requestAnimationFrame(tick);
  }
}
