package com.mediapprove.dto;

import com.mediapprove.domain.Claim;
import com.mediapprove.domain.ClaimOwner;
import com.mediapprove.domain.ClaimStatus;
import com.mediapprove.domain.NetworkStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record ClaimSummaryDto(
        Long id,
        String claimNumber,
        String patientName,
        String policyNumber,
        String hospitalName,
        NetworkStatus networkStatus,
        String diagnosis,
        String procedureCode,
        LocalDate admissionDate,
        LocalDate dischargeDate,
        BigDecimal claimedAmount,
        BigDecimal approvedEstimateAmount,
        BigDecimal patientPayableAmount,
        String currency,
        ClaimStatus status,
        ClaimOwner currentOwner,
        String pendingAction,
        String delayReason,
        Double overallConfidence,
        long findingCount,
        long criticalFindingCount,
        long warningFindingCount,
        boolean needsReview,
        Instant createdAt,
        Instant updatedAt
) {
    public static ClaimSummaryDto from(Claim c, long findingCount, long criticalCount, long warningCount) {
        boolean needsReview = c.getStatus() == ClaimStatus.UNDER_REVIEW
                || (c.getOverallConfidence() != null && c.getOverallConfidence() < 0.80)
                || criticalCount > 0
                || warningCount > 0;
        return new ClaimSummaryDto(
                c.getId(),
                c.getClaimNumber(),
                c.getPatientName(),
                c.getPolicyNumber(),
                c.getHospitalName(),
                c.getNetworkStatus(),
                c.getDiagnosis(),
                c.getProcedureCode(),
                c.getAdmissionDate(),
                c.getDischargeDate(),
                c.getClaimedAmount(),
                c.getApprovedEstimateAmount(),
                c.getPatientPayableAmount(),
                c.getCurrency(),
                c.getStatus(),
                c.getCurrentOwner(),
                c.getPendingAction(),
                c.getDelayReason(),
                c.getOverallConfidence(),
                findingCount,
                criticalCount,
                warningCount,
                needsReview,
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }
}
