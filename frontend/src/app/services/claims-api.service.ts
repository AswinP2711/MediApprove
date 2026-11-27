import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ClaimDetail,
  ClaimSummary,
  DecisionRequest,
  DocumentType,
  GuidelineEntry,
  PolicyClause,
  SamplePacket,
  UpdateExtractedFieldsRequest
} from '../models/claim.models';

@Injectable({ providedIn: 'root' })
export class ClaimsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/claims';

  listClaims(filters?: {
    status?: string;
    owner?: string;
    reviewQueueOnly?: boolean;
    search?: string;
  }): Observable<ClaimSummary[]> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.owner) params = params.set('owner', filters.owner);
    if (filters?.reviewQueueOnly) params = params.set('reviewQueueOnly', 'true');
    if (filters?.search) params = params.set('search', filters.search);
    return this.http.get<ClaimSummary[]>(this.baseUrl, { params });
  }

  getClaim(id: number): Observable<ClaimDetail> {
    return this.http.get<ClaimDetail>(`${this.baseUrl}/${id}`);
  }

  uploadPacket(
    items: { file: File; docType: DocumentType }[],
    existingClaimId?: number
  ): Observable<ClaimDetail> {
    const formData = new FormData();
    if (existingClaimId != null) {
      formData.append('claimId', String(existingClaimId));
    }
    for (const item of items) {
      formData.append('files', item.file, item.file.name);
      formData.append('docTypes', item.docType);
    }
    return this.http.post<ClaimDetail>(`${this.baseUrl}/upload`, formData);
  }

  addOrReplaceDocuments(
    claimId: number,
    items: { file: File; docType: DocumentType }[],
    replaceDocId?: number
  ): Observable<ClaimDetail> {
    const formData = new FormData();
    for (const item of items) {
      formData.append('files', item.file, item.file.name);
      formData.append('docTypes', item.docType);
    }
    if (replaceDocId != null) {
      formData.append('replaceDocId', String(replaceDocId));
    }
    return this.http.post<ClaimDetail>(`${this.baseUrl}/${claimId}/documents`, formData);
  }

  deleteDocument(claimId: number, docId: number): Observable<ClaimDetail> {
    return this.http.delete<ClaimDetail>(`${this.baseUrl}/${claimId}/documents/${docId}`);
  }

  updateExtractedFields(claimId: number, request: UpdateExtractedFieldsRequest): Observable<ClaimDetail> {
    return this.http.patch<ClaimDetail>(`${this.baseUrl}/${claimId}/extracted-fields`, request);
  }

  evaluateClaim(id: number): Observable<ClaimDetail> {
    return this.http.post<ClaimDetail>(`${this.baseUrl}/${id}/evaluate`, {});
  }

  submitDecision(id: number, request: DecisionRequest): Observable<ClaimDetail> {
    return this.http.post<ClaimDetail>(`${this.baseUrl}/${id}/decision`, request);
  }

  getPolicyClauses(): Observable<PolicyClause[]> {
    return this.http.get<PolicyClause[]>(`${this.baseUrl}/policy-clauses`);
  }

  getGuidelines(): Observable<GuidelineEntry[]> {
    return this.http.get<GuidelineEntry[]>(`${this.baseUrl}/guidelines`);
  }

  listSamplePackets(): Observable<SamplePacket[]> {
    return this.http.get<SamplePacket[]>(`${this.baseUrl}/sample-packets`);
  }
}
