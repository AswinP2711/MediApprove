import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ClaimsApiService } from '../../services/claims-api.service';
import { DocumentType, SamplePacket } from '../../models/claim.models';

interface QueuedUploadFile {
  file: File;
  docType: DocumentType;
  sizeLabel: string;
}

@Component({
  selector: 'app-claim-upload',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="upload-header">
      <div>
        <h1>New Claim Packet Upload &amp; AI Extraction</h1>
        <p class="muted">Upload hospital PDFs, JSON, TXT, or scanned bill images to run extraction, policy clause checks, and billing audit.</p>
      </div>
      <a routerLink="/claims" class="btn">← Back to Queue</a>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2 class="card-title">1. Drop Claim Documents</h2>
        <div
          class="dropzone"
          [class.dragging]="dragging()"
          (dragover)="onDragOver($event)"
          (dragleave)="dragging.set(false)"
          (drop)="onDrop($event)"
        >
          <div style="font-size: 28px;">📄</div>
          <div style="font-weight: 700; margin-top: 6px;">Drag &amp; drop claim packet files here</div>
          <div class="small muted" style="margin: 4px 0 12px;">
            Supports PDF (Apache PDFBox), TXT, JSON, or PNG/JPG/WEBP scanned bills (Vision OCR)
          </div>
          <label class="btn btn-primary" style="cursor: pointer;">
            Browse Files
            <input type="file" multiple (change)="onFileSelect($event)" hidden accept=".pdf,.txt,.json,.png,.jpg,.jpeg,.webp" />
          </label>
        </div>

        @if (queuedFiles().length > 0) {
          <div style="margin-top: 16px;">
            <div class="small muted" style="font-weight: 700; margin-bottom: 8px;">
              QUEUED FILES ({{ queuedFiles().length }})
            </div>
            @for (item of queuedFiles(); track item.file.name + $index) {
              <div class="queued-row">
                <div>
                  <strong class="mono small">{{ item.file.name }}</strong>
                  <div class="small muted">{{ item.sizeLabel }}</div>
                </div>
                <div style="display: flex; gap: 8px; align-items: center;">
                  <select class="select" [ngModel]="item.docType" (ngModelChange)="updateDocType($index, $event)" style="width: 175px;">
                    <option value="DISCHARGE_SUMMARY">DISCHARGE_SUMMARY</option>
                    <option value="FINAL_BILL">FINAL_BILL</option>
                    <option value="POLICY">POLICY</option>
                    <option value="PRESCRIPTION">PRESCRIPTION</option>
                    <option value="DIAGNOSTIC_REPORT">DIAGNOSTIC_REPORT</option>
                  </select>
                  <button class="btn btn-sm" (click)="removeFile($index)">✕</button>
                </div>
              </div>
            }
          </div>
        }

        @if (error()) {
          <div class="alert alert-danger" style="margin-top: 14px;">{{ error() }}</div>
        }

        <div style="margin-top: 18px; display: flex; gap: 10px; align-items: center;">
          <button
            class="btn btn-primary"
            [disabled]="queuedFiles().length === 0 || submitting()"
            (click)="submitPacket()"
          >
            {{ submitting() ? 'Running AI Extraction & Rule Audit...' : 'Upload & Evaluate Claim Packet' }}
          </button>
          @if (queuedFiles().length > 0) {
            <button class="btn" [disabled]="submitting()" (click)="queuedFiles.set([])">Clear</button>
          }
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">2. Or Load a Sample Claim Packet</h2>
        <p class="small muted" style="margin-top: 0;">
          Click any preset below to load realistic synthetic files into the uploader queue and inspect or submit them immediately.
        </p>

        @for (sample of samples(); track sample.preset) {
          <div class="sample-card">
            <div>
              <strong>{{ sample.title }}</strong>
              <div class="small muted" style="margin-top: 3px;">{{ sample.description }}</div>
              <div class="small mono" style="margin-top: 6px; color: var(--primary);">
                {{ sample.files.length }} file(s):
                @for (f of sample.files; track f.fileName; let last = $last) {
                  {{ f.fileName }}{{ last ? '' : ', ' }}
                }
              </div>
            </div>
            <button class="btn btn-sm" (click)="loadSample(sample)">Load Preset</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .upload-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
    .upload-header h1 { margin: 0; font-size: 22px; font-weight: 800; }
    .upload-header p { margin: 4px 0 0; font-size: 14px; }
    .dropzone { border: 2px dashed var(--border-strong); border-radius: 12px; padding: 30px 20px; text-align: center; background: var(--surface-subtle); transition: all 0.15s ease; }
    .dropzone.dragging { border-color: var(--primary); background: var(--primary-soft); }
    .queued-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 8px; flex-wrap: wrap; }
    .sample-card { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; margin-bottom: 10px; background: var(--surface-subtle); }
  `]
})
export class ClaimUploadComponent implements OnInit {
  private readonly api = inject(ClaimsApiService);
  private readonly router = inject(Router);

  readonly queuedFiles = signal<QueuedUploadFile[]>([]);
  readonly samples = signal<SamplePacket[]>([]);
  readonly dragging = signal(false);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.api.listSamplePackets().subscribe({
      next: data => this.samples.set(data),
      error: () => {}
    });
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
    this.queuedFiles.update(list => list.filter((_, i) => i !== index));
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
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`
      };
    });
    this.queuedFiles.set(built);
    this.error.set(null);
  }

  submitPacket(): void {
    const files = this.queuedFiles();
    if (files.length === 0) return;

    this.submitting.set(true);
    this.error.set(null);
    this.api.uploadPacket(files.map(f => ({ file: f.file, docType: f.docType }))).subscribe({
      next: detail => {
        this.submitting.set(false);
        this.router.navigate(['/claims', detail.id]);
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(err?.error?.message || 'Upload and evaluation failed.');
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
