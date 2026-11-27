package com.mediapprove.service;

import com.mediapprove.ai.AiExtractionClient;
import com.mediapprove.domain.*;
import com.mediapprove.dto.DecisionRequest;
import com.mediapprove.repository.AuditLogEntryRepository;
import com.mediapprove.repository.ClaimRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

@Service
public class ClaimWorkflowService {

    public static final double CONFIDENCE_THRESHOLD = 0.80;

    private final ClaimRepository claimRepository;
    private final AuditLogEntryRepository auditLogRepository;
    private final AiExtractionClient aiClient;

    public ClaimWorkflowService(ClaimRepository claimRepository,
                                AuditLogEntryRepository auditLogRepository,
                                AiExtractionClient aiClient) {
        this.claimRepository = claimRepository;
        this.auditLogRepository = auditLogRepository;
        this.aiClient = aiClient;
    }

    public void applyAutomatedRouting(Claim claim, ClaimAuditEngine.AuditResult audit) {
        ClaimStatus previous = claim.getStatus();
        List<RuleFinding> findings = audit.findings();

        boolean hasMissingDocs = !audit.missingDocs().isEmpty();
        boolean hasCriticalOrWarning = findings.stream()
                .anyMatch(f -> f.getSeverity() == FindingSeverity.CRITICAL || f.getSeverity() == FindingSeverity.WARNING);
        double confidence = claim.getOverallConfidence() != null ? claim.getOverallConfidence() : 0.0;

        if (hasMissingDocs) {
            claim.setStatus(ClaimStatus.NEEDS_INFO);
            claim.setCurrentOwner(ClaimOwner.HOSPITAL);
            claim.setPendingAction("Upload missing document(s): " + String.join(", ", audit.missingDocs()));
            claim.setDelayReason("Incomplete claim packet (" + String.join(", ", audit.missingDocs()) + " missing)");
        } else if (confidence < CONFIDENCE_THRESHOLD || hasCriticalOrWarning) {
            claim.setStatus(ClaimStatus.UNDER_REVIEW);
            claim.setCurrentOwner(ClaimOwner.INSURER_REVIEWER);
            String topReason = findings.stream()
                    .filter(f -> f.getSeverity() == FindingSeverity.CRITICAL || f.getSeverity() == FindingSeverity.WARNING)
                    .map(RuleFinding::getTitle)
                    .findFirst()
                    .orElse("Low extraction confidence (" + Math.round(confidence * 100) + "% < 80%)");
            claim.setPendingAction("Reviewer adjudication required for flagged policy/billing checks");
            claim.setDelayReason(topReason);
        } else {
            claim.setStatus(ClaimStatus.SUBMITTED);
            claim.setCurrentOwner(ClaimOwner.INSURER_REVIEWER);
            claim.setPendingAction("Ready for fast-track approval sign-off");
            claim.setDelayReason(null);
        }

        claim.setApprovedEstimateAmount(audit.breakdown().approvedEstimateAmount());
        claim.setPatientPayableAmount(audit.breakdown().patientPayableAmount());
        claim.setPlainLanguageSummary(aiClient.generatePlainLanguageSummary(claim, findings, audit.breakdown()));

        recordAudit(claim.getId(), AuditActor.SYSTEM_AI, "AI_COPILOT_EVALUATED", previous, claim.getStatus(),
                "Automated evaluation completed with confidence " + String.format(Locale.US, "%.2f", confidence)
                        + " and " + findings.size() + " rule findings.");
    }

    @Transactional
    public Claim applyReviewerDecision(Claim claim, DecisionRequest request, List<RuleFinding> findings) {
        String decision = request.decision().trim().toUpperCase(Locale.ROOT);
        ClaimStatus previous = claim.getStatus();
        String notes = request.notes() != null ? request.notes().trim() : "";

        switch (decision) {
            case "APPROVE" -> {
                claim.setStatus(ClaimStatus.APPROVED);
                claim.setCurrentOwner(ClaimOwner.PATIENT);
                claim.setPendingAction("Cashless authorization issued; hospital discharge settled");
                claim.setDelayReason(null);
                if (request.approvedAmountOverride() != null) {
                    BigDecimal override = request.approvedAmountOverride().max(BigDecimal.ZERO);
                    claim.setApprovedEstimateAmount(override);
                    if (claim.getClaimedAmount() != null) {
                        claim.setPatientPayableAmount(claim.getClaimedAmount().subtract(override).max(BigDecimal.ZERO));
                    }
                }
                recordAudit(claim.getId(), AuditActor.REVIEWER, "CLAIM_APPROVED", previous, ClaimStatus.APPROVED,
                        notes.isBlank() ? "Approved by insurer reviewer." : notes);
            }
            case "QUERY_HOSPITAL" -> {
                if (notes.isBlank()) {
                    throw new IllegalArgumentException("Query reason is required when querying the hospital.");
                }
                claim.setStatus(ClaimStatus.NEEDS_INFO);
                claim.setCurrentOwner(ClaimOwner.HOSPITAL);
                claim.setPendingAction("Hospital response required: " + notes);
                claim.setDelayReason("Reviewer query to hospital: " + notes);
                recordAudit(claim.getId(), AuditActor.REVIEWER, "QUERIED_HOSPITAL", previous, ClaimStatus.NEEDS_INFO, notes);
            }
            case "REJECT" -> {
                if (notes.isBlank()) {
                    throw new IllegalArgumentException("Rejection reason is required when rejecting a claim.");
                }
                claim.setStatus(ClaimStatus.REJECTED);
                claim.setCurrentOwner(ClaimOwner.PATIENT);
                claim.setPendingAction("Claim rejected; see insurer explanation and appeal options");
                claim.setDelayReason("Rejected: " + notes);
                claim.setApprovedEstimateAmount(BigDecimal.ZERO);
                if (claim.getClaimedAmount() != null) {
                    claim.setPatientPayableAmount(claim.getClaimedAmount());
                }
                recordAudit(claim.getId(), AuditActor.REVIEWER, "CLAIM_REJECTED", previous, ClaimStatus.REJECTED, notes);
            }
            default -> throw new IllegalArgumentException("Unsupported decision: " + request.decision()
                    + ". Expected APPROVE, QUERY_HOSPITAL, or REJECT.");
        }

        claim.setPlainLanguageSummary(aiClient.generatePlainLanguageSummary(claim, findings, null));
        return claimRepository.save(claim);
    }

    public void recordAudit(Long claimId, AuditActor actor, String action,
                            ClaimStatus prev, ClaimStatus next, String notes) {
        AuditLogEntry entry = new AuditLogEntry();
        entry.setClaimId(claimId);
        entry.setActor(actor);
        entry.setAction(action);
        entry.setPreviousStatus(prev);
        entry.setNewStatus(next);
        entry.setNotes(notes);
        auditLogRepository.save(entry);
    }
}
