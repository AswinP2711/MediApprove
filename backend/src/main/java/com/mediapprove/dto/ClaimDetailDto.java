package com.mediapprove.dto;

import com.mediapprove.domain.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record ClaimDetailDto(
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
        String plainLanguageSummary,
        Instant createdAt,
        Instant updatedAt,
        ExtractedPacketData extractedData,
        FinancialBreakdownDto financialBreakdown,
        GuidelineEntry guideline,
        List<ClaimDocument> documents,
        List<RuleFinding> findings,
        List<AuditLogEntry> auditLogs
) {
}
