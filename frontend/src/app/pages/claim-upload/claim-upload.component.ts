import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { ToastService } from '../../services/toast.service';
import { DocumentType, SamplePacket } from '../../models/claim.models';

interface QueuedUploadFile {
  file: File;
  docType: DocumentType;
  sizeLabel: string;
  sourcePreset?: string;
}

@Component({
  selector: 'app-claim-upload',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <h1>AI Copilot Upload Studio</h1>
          <p class="muted">Drop hospital PDFs, JSON, TXT, or scanned bill images to run live extraction, IRDAI policy checks, and billing audit.</p>
        </div>
        <a routerLink="/claims" class="btn">← Back to Queue</a>
      </div>

      <div class="grid-2">
        <div class="card">
          <h2 class="card-title">
            <span>1. Claim Packet Ingestion</span>
            <span class="badge badge-info">Max 50MB · Multi-file</span>
          </h2>

          <div
            class="studio-dropzone"
            [class.dragging]="dragging()"
            (dragover)="onDragOver($event)"
            (dragleave)="dragging.set(false)"
            (drop)="onDrop($event)"
          >
            <div class="doc-type-strip" aria-hidden="true">
              <span class="dt-chip">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
                PDF
              </span>
              <span class="dt-chip">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>
                OCR Scan
              </span>
              <span class="dt-chip">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>
                Itemized Bill
              </span>
              <span class="dt-chip">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>
                Rx / Lab
              </span>
            </div>
            <div style="font-weight: 700; font-size: 15px; margin-top: 10px;">Drag &amp; drop claim packet files here</div>
            <div class="small muted" style="margin: 4px 0 14px;">
              Apache PDFBox extraction, structured JSON/TXT, or PNG/JPG/WEBP Vision OCR
            </div>
            <label class="btn btn-primary" style="cursor: pointer;">
              Browse Local Files
              <input type="file" multiple (change)="onFileSelect($event)" hidden accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
            </label>
          </div>

          @if (queuedFiles().length > 0) {
            <div style="margin-top: 16px;">
              <div class="small muted" style="font-weight: 700; margin-bottom: 8px; letter-spacing: 0.04em;">
                QUEUED PACKET FILES ({{ queuedFiles().length }})
              </div>
              @for (item of queuedFiles(); track item.file.name + $index) {
                <div class="queued-row">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                    <span class="file-chip-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
                    </span>
                    <div style="min-width: 0;">
                      <div class="mono small wrap-cell" style="font-weight: 600;">{{ item.file.name }}</div>
                      <div class="small muted">{{ item.sizeLabel }}</div>
                    </div>
                  </div>
                  <div style="display: flex; gap: 8px; align-items: center;">
                    <select class="select" [ngModel]="item.docType" (ngModelChange)="updateDocType($index, $event)" style="width: 175px;">
                      <option value="DISCHARGE_SUMMARY">Discharge Summary</option>
                      <option value="FINAL_BILL">Final Bill</option>
                      <option value="POLICY">Policy</option>
                      <option value="PRESCRIPTION">Prescription</option>
                      <option value="DIAGNOSTIC_REPORT">Diagnostic Report</option>
                    </select>
                    <button class="btn btn-sm" (click)="removeFile($index)" aria-label="Remove file">✕</button>
                  </div>
                </div>
              }
            </div>
          }

          <!-- Live AI Pipeline Visualizer -->
          <div class="pipeline-box" [class.active]="submitting()">
            <div class="small" style="font-weight: 700; margin-bottom: 10px; display: flex; justify-content: space-between;">
              <span>Live AI &amp; Rule Evaluation Pipeline</span>
              @if (submitting()) {
                <span class="mono" style="color: var(--primary);">Running Stage {{ pipelineStage() }} / 4</span>
              } @else {
                <span class="muted">Ready on upload</span>
              }
            </div>
            <div class="pipeline-grid">
              @for (st of pipelineSteps; track st.num) {
                <div class="pipe-step" [class.running]="submitting() && pipelineStage() === st.num" [class.done]="submitting() && pipelineStage() > st.num">
                  <span class="pipe-num mono">{{ st.num }}</span>
                  <span class="small" style="font-weight: 600;">{{ st.label }}</span>
                </div>
              }
            </div>
          </div>

          @if (error()) {
            <div class="alert alert-danger" style="margin-top: 14px;">{{ error() }}</div>
          }

          <div style="margin-top: 18px; display: flex; gap: 10px; align-items: center;">
            <button
              class="btn btn-primary"
              [disabled]="queuedFiles().length === 0 || submitting()"
              (click)="submitPacket()"
            >
              {{ submitting() ? 'Executing Pipeline...' : 'Upload & Evaluate Claim Packet' }}
            </button>
            @if (queuedFiles().length > 0) {
              <button class="btn" [disabled]="submitting()" (click)="clearQueue()">Clear Queue</button>
            }
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">2. Sample Clinical &amp; Billing Scenarios</h2>
          <p class="small muted" style="margin-top: 0;">
            Load a curated Indian Rupee (₹) test packet into the queue to demonstrate extraction, policy exclusions, or Vision OCR routing.
          </p>

          @for (sample of samples(); track sample.preset) {
            <div class="sample-card" [class.loaded]="loadedPreset() === sample.preset">
              <div style="min-width: 0;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;">
                  <span class="badge" [class]="scenarioTag(sample.preset).cls">{{ scenarioTag(sample.preset).label }}</span>
                  <strong>{{ sample.title }}</strong>
                  @if (loadedPreset() === sample.preset) {
                    <span class="badge badge-success">Loaded ✓</span>
                  }
                </div>
                <div class="small muted">{{ sample.description }}</div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px;">
                  @for (f of sample.files; track f.fileName) {
                    <span class="badge badge-neutral mono" style="font-size: 10.5px;">{{ f.fileName }}</span>
                  }
                </div>
              </div>
              @if (loadedPreset() === sample.preset) {
                <button
                  type="button"
                  class="btn btn-sm"
                  style="color: var(--rose-text); border-color: #FDA4AF; flex-shrink: 0;"
                  [disabled]="submitting()"
                  (click)="unloadSample(sample.preset)"
                >
                  Unload
                </button>
              } @else {
                <button
                  type="button"
                  class="btn btn-sm"
                  style="flex-shrink: 0;"
                  [disabled]="submitting()"
                  (click)="loadSample(sample)"
                >
                  Load Preset
                </button>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .studio-dropzone { border: 2px dashed #CBD5E1; border-radius: 16px; padding: 28px 20px; text-align: center; background: linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%); transition: border-color 200ms var(--ease-out), background-color 200ms var(--ease-out), box-shadow 200ms var(--ease-out); }
    .studio-dropzone:hover, .studio-dropzone.dragging { border-color: var(--primary); background: #F0FDFA; box-shadow: 0 0 0 4px rgba(13, 148, 136, 0.10); }
    .doc-type-strip { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
    .dt-chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; background: #fff; border: 1px solid var(--border); font-size: 11px; font-weight: 600; color: var(--text-muted); }
    .dt-chip svg { width: 13px; height: 13px; color: var(--primary); }
    .queued-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; margin-bottom: 8px; background: var(--surface-subtle); flex-wrap: wrap; }
    .file-chip-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--primary-soft); color: var(--primary-hover); display: grid; place-items: center; flex-shrink: 0; }
    .file-chip-icon svg { width: 16px; height: 16px; }
    .pipeline-box { margin-top: 16px; padding: 14px; border-radius: 12px; background: var(--surface-subtle); border: 1px solid var(--border); }
    .pipeline-box.active { border-color: rgba(13, 148, 136, 0.45); background: #F0FDFA; }
    .pipeline-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .pipe-step { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 9px; background: #fff; border: 1px solid var(--border); opacity: 0.72; transition: opacity 180ms var(--ease-out), border-color 180ms var(--ease-out); }
    .pipe-step.running { opacity: 1; border-color: var(--primary); box-shadow: 0 2px 8px rgba(13, 148, 136, 0.14); }
    .pipe-step.done { opacity: 1; border-color: #6EE7B7; background: #ECFDF5; }
    .pipe-num { width: 20px; height: 20px; border-radius: 6px; background: var(--surface-muted); display: grid; place-items: center; font-size: 11px; font-weight: 700; }
    .pipe-step.running .pipe-num { background: var(--primary); color: #fff; }
    .pipe-step.done .pipe-num { background: var(--emerald); color: #fff; }
    .sample-card { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px; border: 1px solid var(--border); border-radius: 14px; margin-bottom: 10px; background: var(--surface-subtle); transition: border-color 180ms var(--ease-out), transform 180ms var(--ease-out); }
    .sample-card.loaded { border-color: var(--primary); background: #F0FDFA; }
    @media (hover: hover) and (pointer: fine) { .sample-card:hover { transform: translateY(-1px); border-color: #94A3B8; } }
  `]
})
export class ClaimUploadComponent implements OnInit {
  private readonly api = inject(ClaimsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly queuedFiles = signal<QueuedUploadFile[]>([]);
  readonly samples = signal<SamplePacket[]>([]);
  readonly dragging = signal(false);
  readonly submitting = signal(false);
  readonly pipelineStage = signal(1);
  readonly loadedPreset = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly pipelineSteps = [
    { num: 1, label: 'OCR & Vision Parse' },
    { num: 2, label: 'IRDAI Policy Clause Check' },
    { num: 3, label: 'Clinical LOS Benchmark' },
    { num: 4, label: 'Billing Fraud Audit' }
  ];

  ngOnInit(): void {
    this.api.listSamplePackets().subscribe({
      next: data => this.samples.set(data),
      error: () => {}
    });
  }

  scenarioTag(preset: string): { label: string; cls: string } {
    switch (preset) {
      case 'clean-cardiac': return { label: 'Fast-Track Clean', cls: 'badge-success' };
      case 'billing-anomaly': return { label: 'Fraud & Billing Anomaly', cls: 'badge-danger' };
      case 'missing-bill': return { label: 'Incomplete Docs', cls: 'badge-orange' };
      case 'scanned-bill-ocr': return { label: 'Vision OCR Scan', cls: 'badge-info' };
      default: return { label: 'Scenario', cls: 'badge-neutral' };
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (event.dataTransfer?.files?.length) {
      this.appendFiles(Array.from(event.dataTransfer.files));
    }
  }

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.appendFiles(Array.from(input.files));
      input.value = '';
    }
  }

  updateDocType(index: number, docType: DocumentType): void {
    this.queuedFiles.update(list =>
      list.map((item, i) => (i === index ? { ...item, docType } : item))
    );
  }

  removeFile(index: number): void {
    const removed = this.queuedFiles()[index];
    const next = this.queuedFiles().filter((_, i) => i !== index);
    this.queuedFiles.set(next);
    if (next.length === 0 || (removed?.sourcePreset && removed.sourcePreset === this.loadedPreset())) {
      this.loadedPreset.set(null);
    }
  }

  clearQueue(): void {
    this.queuedFiles.set([]);
    this.loadedPreset.set(null);
    this.error.set(null);
  }

  unloadSample(preset: string): void {
    this.queuedFiles.update(list => list.filter(item => item.sourcePreset !== preset));
    if (this.loadedPreset() === preset) {
      this.loadedPreset.set(null);
    }
    this.error.set(null);
    this.toast.show('Sample Unloaded', 'Removed sample files from upload queue.', 'sky');
  }

  loadSample(sample: SamplePacket): void {
    const built: QueuedUploadFile[] = sample.files.map(sf => {
      let blob: Blob;
      if (sf.base64Encoded) {
        const bin = atob(sf.content);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        blob = new Blob([bytes], { type: sf.contentType });
      } else {
        blob = new Blob([sf.content], { type: sf.contentType });
      }
      const file = new File([blob], sf.fileName, { type: sf.contentType });
      return {
        file,
        docType: sf.docType,
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        sourcePreset: sample.preset
      };
    });
    this.queuedFiles.set(built);
    this.loadedPreset.set(sample.preset);
    this.error.set(null);
    this.toast.show('Sample Scenario Loaded', `${sample.title} (${built.length} file${built.length === 1 ? '' : 's'} queued).`, 'sky');
  }

  submitPacket(): void {
    const files = this.queuedFiles();
    if (files.length === 0) return;

    this.submitting.set(true);
    this.pipelineStage.set(1);
    this.error.set(null);

    const timer = setInterval(() => {
      this.pipelineStage.update(s => (s < 4 ? s + 1 : 4));
    }, 240);

    this.api.uploadPacket(files.map(f => ({ file: f.file, docType: f.docType }))).subscribe({
      next: detail => {
        clearInterval(timer);
        this.pipelineStage.set(4);
        this.submitting.set(false);
        this.toast.show(`Claim ${detail.claimNumber} Evaluated`, `${detail.status} · ${Math.round((detail.overallConfidence || 0) * 100)}% AI confidence.`, 'emerald');
        this.router.navigate(['/claims', detail.id]);
      },
      error: err => {
        clearInterval(timer);
        this.submitting.set(false);
        const msg = err?.error?.message || 'Upload and evaluation failed.';
        this.error.set(msg);
        this.toast.show('Upload Failed', msg, 'rose');
      }
    });
  }

  private appendFiles(files: File[]): void {
    const mapped = files.map(file => ({
      file,
      docType: this.inferDocType(file.name),
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`
    }));
    this.queuedFiles.update(curr => [...curr, ...mapped]);
    this.loadedPreset.set(null);
  }

  private inferDocType(name: string): DocumentType {
    const lower = name.toLowerCase();
    if (lower.includes('policy')) return 'POLICY';
    if (lower.includes('bill') || lower.includes('invoice')) return 'FINAL_BILL';
    if (lower.includes('rx') || lower.includes('prescrip')) return 'PRESCRIPTION';
    if (lower.includes('diag') || lower.includes('lab') || lower.includes('report')) return 'DIAGNOSTIC_REPORT';
    return 'DISCHARGE_SUMMARY';
  }
}
