package com.mediapprove.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mediapprove.ai.AiExtractionClient;
import com.mediapprove.ai.DocumentExtractionResult;
import com.mediapprove.domain.*;
import com.mediapprove.dto.*;
import com.mediapprove.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.*;

@Service
public class ClaimApplicationService {

    private static final Logger log = LoggerFactory.getLogger(ClaimApplicationService.class);
    private static final String MANUAL_EDIT_DOC = "Manual Edit";

    private final ClaimRepository claimRepository;
    private final ClaimDocumentRepository documentRepository;
    private final RuleFindingRepository findingRepository;
    private final AuditLogEntryRepository auditLogRepository;
    private final GuidelineEntryRepository guidelineRepository;
    private final PdfTextExtractorService pdfTextExtractor;
    private final AiExtractionClient aiClient;
    private final ClaimAuditEngine auditEngine;
    private final ClaimWorkflowService workflowService;
    private final ObjectMapper objectMapper;

    public ClaimApplicationService(ClaimRepository claimRepository,
                                   ClaimDocumentRepository documentRepository,
                                   RuleFindingRepository findingRepository,
                                   AuditLogEntryRepository auditLogRepository,
                                   GuidelineEntryRepository guidelineRepository,
                                   PdfTextExtractorService pdfTextExtractor,
                                   AiExtractionClient aiClient,
                                   ClaimAuditEngine auditEngine,
                                   ClaimWorkflowService workflowService,
                                   ObjectMapper objectMapper) {
        this.claimRepository = claimRepository;
        this.documentRepository = documentRepository;
        this.findingRepository = findingRepository;
        this.auditLogRepository = auditLogRepository;
        this.guidelineRepository = guidelineRepository;
        this.pdfTextExtractor = pdfTextExtractor;
        this.aiClient = aiClient;
        this.auditEngine = auditEngine;
        this.workflowService = workflowService;
        this.objectMapper = objectMapper;
    }

    public List<ClaimSummaryDto> listClaims(String statusFilter, String ownerFilter,
                                            Boolean reviewQueueOnly, String search) {
        List<Claim> all = claimRepository.findAllByOrderByUpdatedAtDesc();
        List<ClaimSummaryDto> summaries = new ArrayList<>();

        for (Claim c : all) {
            List<RuleFinding> findings = findingRepository.findByClaimIdOrderByIdAsc(c.getId());
            long critical = findings.stream().filter(f -> f.getSeverity() == FindingSeverity.CRITICAL).count();
            long warning = findings.stream().filter(f -> f.getSeverity() == FindingSeverity.WARNING).count();
            ClaimSummaryDto dto = ClaimSummaryDto.from(c, findings.size(), critical, warning);

            if (statusFilter != null && !statusFilter.isBlank()
                    && !c.getStatus().name().equalsIgnoreCase(statusFilter.trim())) {
                continue;
            }
            if (ownerFilter != null && !ownerFilter.isBlank()
                    && !c.getCurrentOwner().name().equalsIgnoreCase(ownerFilter.trim())) {
                continue;
            }
            if (Boolean.TRUE.equals(reviewQueueOnly)) {
                boolean inQueue = (c.getStatus() == ClaimStatus.UNDER_REVIEW || c.getStatus() == ClaimStatus.SUBMITTED)
                        && (dto.needsReview() || c.getStatus() == ClaimStatus.SUBMITTED);
                if (!inQueue) continue;
            }
            if (search != null && !search.isBlank()) {
                String q = search.toLowerCase(Locale.ROOT);
                boolean matches = contains(c.getClaimNumber(), q)
                        || contains(c.getPatientName(), q)
                        || contains(c.getPolicyNumber(), q)
                        || contains(c.getHospitalName(), q)
                        || contains(c.getDiagnosis(), q);
                if (!matches) continue;
            }
            summaries.add(dto);
        }
        return summaries;
    }

    public ClaimDetailDto getClaimDetail(Long id) {
        Claim claim = findClaim(id);
        return toDetailDto(claim);
    }

    @Transactional
    public ClaimDetailDto uploadAndProcess(Long existingClaimId,
                                           List<MultipartFile> files,
                                           List<String> docTypes) throws Exception {
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("At least one claim document file is required.");
        }

        Claim claim;
        boolean isNew = (existingClaimId == null);
        if (isNew) {
            claim = new Claim();
            claim.setClaimNumber(generateClaimNumber());
            claim.setStatus(ClaimStatus.SUBMITTED);
            claim.setCurrentOwner(ClaimOwner.AI_COPILOT);
            claim = claimRepository.save(claim);
        } else {
            claim = findClaim(existingClaimId);
            ensureMutable(claim, "upload documents");
        }

        List<ClaimDocument> saved = persistUploadedFiles(claim.getId(), files, docTypes);
        String fileNames = saved.stream().map(ClaimDocument::getFileName).reduce((a, b) -> a + ", " + b).orElse("");

        workflowService.recordAudit(claim.getId(), AuditActor.HOSPITAL_USER,
                isNew ? "CLAIM_PACKET_UPLOADED" : "DOCUMENT_ADDED",
                claim.getStatus(), claim.getStatus(),
                (isNew ? "Uploaded " : "Added ") + saved.size() + " document(s): " + fileNames);

        return evaluateFromDocuments(claim);
    }

    @Transactional
    public ClaimDetailDto addOrReplaceDocuments(Long claimId,
                                                List<MultipartFile> files,
                                                List<String> docTypes,
                                                Long replaceDocId) throws Exception {
        if (files == null || files.isEmpty()) {
            throw new IllegalArgumentException("At least one claim document file is required.");
        }
        Claim claim = findClaim(claimId);
        ensureMutable(claim, "add or replace documents");

        String replacedNote = "";
        if (replaceDocId != null) {
            ClaimDocument existing = findClaimDocument(claimId, replaceDocId);
            deleteLocalFileIfPresent(existing);
            documentRepository.delete(existing);
            replacedNote = " (replaced " + existing.getDocType() + ": " + existing.getFileName() + ")";
        }

        List<ClaimDocument> saved = persistUploadedFiles(claimId, files, docTypes);
        String fileNames = saved.stream().map(ClaimDocument::getFileName).reduce((a, b) -> a + ", " + b).orElse("");

        workflowService.recordAudit(claimId, AuditActor.HOSPITAL_USER, "DOCUMENT_ADDED",
                claim.getStatus(), claim.getStatus(),
                "Added " + saved.size() + " document(s): " + fileNames + replacedNote);

        return evaluateFromDocuments(claim);
    }

    @Transactional
    public ClaimDetailDto deleteDocument(Long claimId, Long docId) {
        Claim claim = findClaim(claimId);
        ensureMutable(claim, "delete documents");

        ClaimDocument doc = findClaimDocument(claimId, docId);
        deleteLocalFileIfPresent(doc);
        documentRepository.delete(doc);

        workflowService.recordAudit(claimId, AuditActor.HOSPITAL_USER, "DOCUMENT_REMOVED",
                claim.getStatus(), claim.getStatus(),
                "Removed " + doc.getDocType() + " (" + doc.getFileName() + ").");

        return evaluateFromDocuments(claim);
    }

    @Transactional
    public ClaimDetailDto updateExtractedFields(Long claimId, UpdateExtractedFieldsRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        Claim claim = findClaim(claimId);
        ensureMutable(claim, "edit extracted fields");

        if (request.claimedAmount() != null && request.claimedAmount().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Claimed amount cannot be negative.");
        }
        if (request.roomRatePerDay() != null && request.roomRatePerDay().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Room rate per day cannot be negative.");
        }
        if (request.policyAgeMonths() != null && request.policyAgeMonths() < 0) {
            throw new IllegalArgumentException("Policy age months cannot be negative.");
        }

        List<ClaimDocument> docs = documentRepository.findByClaimIdOrderByUploadedAtAsc(claimId);
        ExtractedPacketData packet = readJson(claim.getExtractedFieldsJson(), ExtractedPacketData.class);
        if (packet == null) {
            packet = mergeDocuments(docs);
        }

        LocalDate nextAdmission = request.admissionDate() != null ? request.admissionDate() : packet.getAdmissionDate();
        LocalDate nextDischarge = request.dischargeDate() != null ? request.dischargeDate() : packet.getDischargeDate();
        if (nextAdmission != null && nextDischarge != null && nextDischarge.isBefore(nextAdmission)) {
            throw new IllegalArgumentException("Discharge date cannot be before admission date.");
        }

        List<String> changes = new ArrayList<>();
        if (request.patientName() != null) {
            packet.setPatientName(request.patientName().trim());
            upsertManualField(packet, "patientName", packet.getPatientName());
            changes.add("patientName");
        }
        if (request.policyNumber() != null) {
            packet.setPolicyNumber(request.policyNumber().trim());
            upsertManualField(packet, "policyNumber", packet.getPolicyNumber());
            changes.add("policyNumber");
        }
        if (request.hospitalName() != null) {
            packet.setHospitalName(request.hospitalName().trim());
            upsertManualField(packet, "hospitalName", packet.getHospitalName());
            changes.add("hospitalName");
        }
        if (request.networkStatus() != null) {
            packet.setNetworkStatus(request.networkStatus());
            upsertManualField(packet, "networkStatus", request.networkStatus().name());
            changes.add("networkStatus");
        }
        if (request.diagnosis() != null) {
            packet.setDiagnosis(request.diagnosis().trim());
            upsertManualField(packet, "diagnosis", packet.getDiagnosis());
            changes.add("diagnosis");
        }
        if (request.procedureCode() != null) {
            packet.setProcedureCode(request.procedureCode().trim().toUpperCase(Locale.ROOT));
            upsertManualField(packet, "procedureCode", packet.getProcedureCode());
            changes.add("procedureCode");
        }
        if (request.admissionDate() != null) {
            packet.setAdmissionDate(request.admissionDate());
            upsertManualField(packet, "admissionDate", request.admissionDate().toString());
            changes.add("admissionDate");
        }
        if (request.dischargeDate() != null) {
            packet.setDischargeDate(request.dischargeDate());
            upsertManualField(packet, "dischargeDate", request.dischargeDate().toString());
            changes.add("dischargeDate");
        }
        if (request.claimedAmount() != null) {
            packet.setClaimedAmount(request.claimedAmount());
            upsertManualField(packet, "claimedAmount", "₹" + request.claimedAmount().toPlainString());
            changes.add("claimedAmount");
        }
        if (request.roomRatePerDay() != null) {
            packet.setRoomRatePerDay(request.roomRatePerDay());
            upsertManualField(packet, "roomRatePerDay", "₹" + request.roomRatePerDay().toPlainString());
            changes.add("roomRatePerDay");
        }
        if (request.policyAgeMonths() != null) {
            packet.setPolicyAgeMonths(request.policyAgeMonths());
            upsertManualField(packet, "policyAgeMonths", request.policyAgeMonths() + " months");
            changes.add("policyAgeMonths");
        }
        if (request.preExistingMentioned() != null) {
            packet.setPreExistingMentioned(request.preExistingMentioned());
            changes.add("preExistingMentioned");
        }
        if (request.complicationJustification() != null) {
            packet.setComplicationJustification(request.complicationJustification());
            changes.add("complicationJustification");
        }

        if (changes.isEmpty()) {
            throw new IllegalArgumentException("At least one extracted field update is required.");
        }

        packet.setOverallConfidence(computeConfidence(docs, packet));

        workflowService.recordAudit(claimId, AuditActor.REVIEWER, "FIELDS_EDITED",
                claim.getStatus(), claim.getStatus(),
                "Updated extracted field(s): " + String.join(", ", changes));

        return evaluatePacket(claim, docs, packet);
    }

    @Transactional
    public ClaimDetailDto evaluateClaim(Long claimId) {
        Claim claim = findClaim(claimId);
        List<ClaimDocument> docs = documentRepository.findByClaimIdOrderByUploadedAtAsc(claimId);
        ExtractedPacketData existing = readJson(claim.getExtractedFieldsJson(), ExtractedPacketData.class);
        boolean hasManualEdits = existing != null && existing.getFields() != null
                && existing.getFields().stream().anyMatch(f -> MANUAL_EDIT_DOC.equals(f.documentName()));

        ExtractedPacketData packet = hasManualEdits ? existing : mergeDocuments(docs);
        return evaluatePacket(claim, docs, packet);
    }

    @Transactional
    public ClaimDetailDto decideClaim(Long claimId, DecisionRequest request) {
        Claim claim = findClaim(claimId);
        List<RuleFinding> findings = findingRepository.findByClaimIdOrderByIdAsc(claimId);
        workflowService.applyReviewerDecision(claim, request, findings);
        return toDetailDto(claim);
    }

    public ClaimDetailDto toDetailDto(Claim claim) {
        List<ClaimDocument> docs = documentRepository.findByClaimIdOrderByUploadedAtAsc(claim.getId());
        List<RuleFinding> findings = findingRepository.findByClaimIdOrderByIdAsc(claim.getId());
        List<AuditLogEntry> logs = auditLogRepository.findByClaimIdOrderByTimestampAsc(claim.getId());
        GuidelineEntry guideline = claim.getProcedureCode() != null
                ? guidelineRepository.findById(claim.getProcedureCode()).orElse(null)
                : null;

        ExtractedPacketData extracted = readJson(claim.getExtractedFieldsJson(), ExtractedPacketData.class);
        FinancialBreakdownDto breakdown = readJson(claim.getFinancialBreakdownJson(), FinancialBreakdownDto.class);

        return new ClaimDetailDto(
                claim.getId(),
                claim.getClaimNumber(),
                claim.getPatientName(),
                claim.getPolicyNumber(),
                claim.getHospitalName(),
                claim.getNetworkStatus(),
                claim.getDiagnosis(),
                claim.getProcedureCode(),
                claim.getAdmissionDate(),
                claim.getDischargeDate(),
                claim.getClaimedAmount(),
                claim.getApprovedEstimateAmount(),
                claim.getPatientPayableAmount(),
                claim.getCurrency(),
                claim.getStatus(),
                claim.getCurrentOwner(),
                claim.getPendingAction(),
                claim.getDelayReason(),
                claim.getOverallConfidence(),
                claim.getPlainLanguageSummary(),
                claim.getCreatedAt(),
                claim.getUpdatedAt(),
                extracted,
                breakdown,
                guideline,
                docs,
                findings,
                logs
        );
    }

    private ClaimDetailDto evaluateFromDocuments(Claim claim) {
        List<ClaimDocument> docs = documentRepository.findByClaimIdOrderByUploadedAtAsc(claim.getId());
        ExtractedPacketData mergedPacket = mergeDocuments(docs);
        return evaluatePacket(claim, docs, mergedPacket);
    }

    private ClaimDetailDto evaluatePacket(Claim claim, List<ClaimDocument> docs, ExtractedPacketData packet) {
        applyPacketToClaim(claim, packet);

        GuidelineEntry guideline = notBlank(claim.getProcedureCode())
                ? guidelineRepository.findById(claim.getProcedureCode()).orElse(null)
                : null;

        ClaimAuditEngine.AuditResult result = auditEngine.evaluate(claim, docs, packet, guideline);

        findingRepository.deleteByClaimId(claim.getId());
        findingRepository.saveAll(result.findings());

        claim.setExtractedFieldsJson(writeJson(packet));
        claim.setFinancialBreakdownJson(writeJson(result.breakdown()));
        workflowService.applyAutomatedRouting(claim, result);
        claimRepository.save(claim);

        return toDetailDto(claim);
    }

    private List<ClaimDocument> persistUploadedFiles(Long claimId,
                                                     List<MultipartFile> files,
                                                     List<String> docTypes) throws Exception {
        List<ClaimDocument> saved = new ArrayList<>();
        for (int i = 0; i < files.size(); i++) {
            MultipartFile file = files.get(i);
            if (file.isEmpty()) continue;
            String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document-" + (i + 1);
            String contentType = file.getContentType() != null ? file.getContentType() : "application/octet-stream";
            DocumentType docType = resolveDocType(fileName, docTypes != null && i < docTypes.size() ? docTypes.get(i) : null);

            byte[] bytes = file.getBytes();
            String rawText = pdfTextExtractor.extractText(fileName, contentType, bytes);
            DocumentExtractionResult extracted = aiClient.extractDocument(fileName, contentType, docType, rawText, bytes);

            ClaimDocument doc = new ClaimDocument();
            doc.setClaimId(claimId);
            doc.setDocType(docType);
            doc.setFileName(fileName);
            doc.setContentType(contentType);
            doc.setExtractedText(extracted.extractedText());
            doc.setStructuredJson(extracted.structuredJson());
            doc.setExtractionConfidence(extracted.confidence());
            saved.add(documentRepository.save(doc));
        }
        if (saved.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file(s) were empty.");
        }
        return saved;
    }

    private ExtractedPacketData mergeDocuments(List<ClaimDocument> docs) {
        ExtractedPacketData merged = new ExtractedPacketData();
        merged.setClaimedAmount(BigDecimal.ZERO);

        List<BillLineItemDto> allLines = new ArrayList<>();
        List<ExtractedFieldDto> allFields = new ArrayList<>();
        List<Double> docConfs = new ArrayList<>();

        for (ClaimDocument doc : docs) {
            if (doc.getExtractionConfidence() != null) {
                docConfs.add(doc.getExtractionConfidence());
            }
            if (doc.getStructuredJson() == null || doc.getStructuredJson().isBlank()) continue;
            ExtractedPacketData part = readJson(doc.getStructuredJson(), ExtractedPacketData.class);
            if (part == null) continue;

            if (notBlank(part.getPatientName())) merged.setPatientName(part.getPatientName());
            if (notBlank(part.getPolicyNumber())) merged.setPolicyNumber(part.getPolicyNumber());
            if (notBlank(part.getHospitalName())) merged.setHospitalName(part.getHospitalName());
            if (part.getNetworkStatus() != null) merged.setNetworkStatus(part.getNetworkStatus());
            if (notBlank(part.getDiagnosis())) merged.setDiagnosis(part.getDiagnosis());
            if (notBlank(part.getProcedureCode())) merged.setProcedureCode(part.getProcedureCode());
            if (part.getAdmissionDate() != null) merged.setAdmissionDate(part.getAdmissionDate());
            if (part.getDischargeDate() != null) merged.setDischargeDate(part.getDischargeDate());
            if (part.getBillStartDate() != null) merged.setBillStartDate(part.getBillStartDate());
            if (part.getBillEndDate() != null) merged.setBillEndDate(part.getBillEndDate());
            if (part.getPolicyAgeMonths() != null) merged.setPolicyAgeMonths(part.getPolicyAgeMonths());
            if (part.isPreExistingMentioned()) merged.setPreExistingMentioned(true);
            if (part.isComplicationJustification()) merged.setComplicationJustification(true);
            if (part.getRoomDays() != null) merged.setRoomDays(part.getRoomDays());
            if (part.getRoomRatePerDay() != null) merged.setRoomRatePerDay(part.getRoomRatePerDay());
            if (part.getClaimedAmount() != null && part.getClaimedAmount().compareTo(BigDecimal.ZERO) > 0) {
                merged.setClaimedAmount(part.getClaimedAmount());
            }
            if (part.getLineItems() != null) allLines.addAll(part.getLineItems());
            if (part.getFields() != null) allFields.addAll(part.getFields());
        }

        merged.setLineItems(allLines);
        merged.setFields(allFields);
        double avgConf = docConfs.isEmpty() ? 0.0 : docConfs.stream().mapToDouble(Double::doubleValue).average().orElse(0.85);
        merged.setOverallConfidence(Math.round(avgConf * 100.0) / 100.0);
        return merged;
    }

    private double computeConfidence(List<ClaimDocument> docs, ExtractedPacketData packet) {
        if (packet.getFields() != null && !packet.getFields().isEmpty()) {
            double avg = packet.getFields().stream().mapToDouble(ExtractedFieldDto::confidence).average().orElse(0.85);
            return Math.round(avg * 100.0) / 100.0;
        }
        double docAvg = docs.stream()
                .map(ClaimDocument::getExtractionConfidence)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average()
                .orElse(0.85);
        return Math.round(docAvg * 100.0) / 100.0;
    }

    private void upsertManualField(ExtractedPacketData packet, String fieldName, String value) {
        List<ExtractedFieldDto> fields = packet.getFields() != null
                ? new ArrayList<>(packet.getFields())
                : new ArrayList<>();
        fields.removeIf(f -> fieldName.equals(f.fieldName()));
        fields.add(new ExtractedFieldDto(fieldName, value, 1.0, "Manually corrected", MANUAL_EDIT_DOC));
        packet.setFields(fields);
    }

    private void applyPacketToClaim(Claim claim, ExtractedPacketData p) {
        claim.setPatientName(notBlank(p.getPatientName()) ? p.getPatientName() : null);
        claim.setPolicyNumber(notBlank(p.getPolicyNumber()) ? p.getPolicyNumber() : null);
        claim.setHospitalName(notBlank(p.getHospitalName()) ? p.getHospitalName() : null);
        claim.setNetworkStatus(p.getNetworkStatus() != null ? p.getNetworkStatus() : NetworkStatus.IN_NETWORK);
        claim.setDiagnosis(notBlank(p.getDiagnosis()) ? p.getDiagnosis() : null);
        claim.setProcedureCode(notBlank(p.getProcedureCode()) ? p.getProcedureCode() : null);
        claim.setAdmissionDate(p.getAdmissionDate());
        claim.setDischargeDate(p.getDischargeDate());
        claim.setClaimedAmount(p.getClaimedAmount() != null ? p.getClaimedAmount() : BigDecimal.ZERO);
        claim.setOverallConfidence(p.getOverallConfidence());
    }

    private Claim findClaim(Long claimId) {
        return claimRepository.findById(claimId)
                .orElseThrow(() -> new NoSuchElementException("Claim not found: " + claimId));
    }

    private ClaimDocument findClaimDocument(Long claimId, Long docId) {
        ClaimDocument doc = documentRepository.findById(docId)
                .orElseThrow(() -> new NoSuchElementException("Document not found: " + docId));
        if (!claimId.equals(doc.getClaimId())) {
            throw new IllegalArgumentException("Document " + docId + " does not belong to claim " + claimId);
        }
        return doc;
    }

    private void ensureMutable(Claim claim, String actionDesc) {
        if (claim.getStatus() == ClaimStatus.APPROVED || claim.getStatus() == ClaimStatus.REJECTED) {
            throw new IllegalStateException("Cannot " + actionDesc + " once a claim is " + claim.getStatus() + ".");
        }
    }

    private void deleteLocalFileIfPresent(ClaimDocument doc) {
        if (doc.getStoragePath() == null || doc.getStoragePath().isBlank()) {
            return;
        }
        try {
            Files.deleteIfExists(Path.of(doc.getStoragePath()));
        } catch (IOException ex) {
            log.warn("Could not delete local file at {}: {}", doc.getStoragePath(), ex.getMessage());
        }
    }

    private DocumentType resolveDocType(String fileName, String explicitType) {
        if (explicitType != null && !explicitType.isBlank()) {
            try {
                return DocumentType.valueOf(explicitType.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ignored) {
            }
        }
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.contains("policy")) return DocumentType.POLICY;
        if (lower.contains("discharge")) return DocumentType.DISCHARGE_SUMMARY;
        if (lower.contains("bill") || lower.contains("invoice")) return DocumentType.FINAL_BILL;
        if (lower.contains("rx") || lower.contains("prescrip")) return DocumentType.PRESCRIPTION;
        if (lower.contains("diag") || lower.contains("lab") || lower.contains("report")) return DocumentType.DIAGNOSTIC_REPORT;
        return DocumentType.DISCHARGE_SUMMARY;
    }

    private String generateClaimNumber() {
        long count = claimRepository.count() + 1001;
        String candidate = "CLM-" + count;
        while (claimRepository.findByClaimNumber(candidate).isPresent()) {
            count++;
            candidate = "CLM-" + count;
        }
        return candidate;
    }

    private String writeJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }

    private <T> T readJson(String json, Class<T> type) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, type);
        } catch (Exception e) {
            return null;
        }
    }

    private boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private boolean contains(String haystack, String needle) {
        return haystack != null && haystack.toLowerCase(Locale.ROOT).contains(needle);
    }
}
