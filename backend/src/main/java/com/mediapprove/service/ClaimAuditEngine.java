package com.mediapprove.service;

import com.mediapprove.ai.AiExtractionClient;
import com.mediapprove.ai.ClauseMatchResult;
import com.mediapprove.domain.*;
import com.mediapprove.dto.*;
import com.mediapprove.policy.PolicyClause;
import com.mediapprove.policy.SeededPolicyCatalog;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class ClaimAuditEngine {

    private static final BigDecimal ROOM_RENT_DAILY_CAP = SeededPolicyCatalog.DAILY_ROOM_RENT_CAP;
    private static final BigDecimal ICU_DAILY_CAP = SeededPolicyCatalog.DAILY_ICU_CAP;
    private static final BigDecimal OUT_OF_NETWORK_COPAY_RATE = new BigDecimal("0.20");
    private static final Locale IN_LOCALE = new Locale("en", "IN");
    private static final Set<String> NON_PAYABLE_KEYWORDS = Set.of(
            "admission kit", "gloves", "thermometer", "toiletr", "bio-medical", "biomedical",
            "dietitian", "guest meal", "hygiene", "registration fee", "administrative"
    );

    private final SeededPolicyCatalog policyCatalog;
    private final AiExtractionClient aiClient;

    public ClaimAuditEngine(SeededPolicyCatalog policyCatalog, AiExtractionClient aiClient) {
        this.policyCatalog = policyCatalog;
        this.aiClient = aiClient;
    }

    public AuditResult evaluate(Claim claim,
                                List<ClaimDocument> documents,
                                ExtractedPacketData packet,
                                GuidelineEntry guideline) {
        List<RuleFinding> findings = new ArrayList<>();

        Set<DocumentType> presentTypes = new HashSet<>();
        for (ClaimDocument doc : documents) {
            presentTypes.add(doc.getDocType());
        }
        List<String> missingDocs = new ArrayList<>();
        if (!presentTypes.contains(DocumentType.DISCHARGE_SUMMARY)) {
            missingDocs.add("DISCHARGE_SUMMARY");
        }
        if (!presentTypes.contains(DocumentType.FINAL_BILL)) {
            missingDocs.add("FINAL_BILL");
        }
        if (!missingDocs.isEmpty()) {
            PolicyClause c71 = clause("Clause 7.1");
            findings.add(finding(claim.getId(), FindingCategory.MISSING_DOC, FindingSeverity.CRITICAL,
                    "Missing mandatory claim document(s): " + String.join(", ", missingDocs),
                    "Cashless adjudication cannot proceed without " + String.join(" and ", missingDocs)
                            + ". Routed back to hospital for submission.",
                    c71.citation(), c71.clauseText(), 1.0));
        }

        List<ClauseMatchResult> clauseMatches = aiClient.mapFactsToPolicyClauses(packet, policyCatalog.getAllClauses());
        boolean fullExclusionTriggered = false;

        for (ClauseMatchResult match : clauseMatches) {
            if ("EXCLUSION_RISK".equals(match.verdict())) {
                fullExclusionTriggered = true;
                findings.add(finding(claim.getId(), FindingCategory.COVERAGE, FindingSeverity.CRITICAL,
                        match.clauseNumber() + " violation: " + match.clauseTitle(),
                        match.rationale(),
                        match.clauseNumber() + " " + match.clauseTitle(),
                        match.quotedClauseText(),
                        match.confidence()));
            } else if ("OUT_OF_NETWORK".equals(match.verdict())) {
                findings.add(finding(claim.getId(), FindingCategory.COVERAGE, FindingSeverity.WARNING,
                        "Out-of-network hospital admission",
                        match.rationale(),
                        match.clauseNumber() + " " + match.clauseTitle(),
                        match.quotedClauseText(),
                        match.confidence()));
            } else if ("COVERED".equals(match.verdict())) {
                findings.add(finding(claim.getId(), FindingCategory.COVERAGE, FindingSeverity.INFO,
                        match.clauseTitle() + " verified",
                        match.rationale(),
                        match.clauseNumber() + " " + match.clauseTitle(),
                        match.quotedClauseText(),
                        match.confidence()));
            }
        }

        List<BillLineItemDto> auditedLines = new ArrayList<>();
        Set<String> seenLineSignatures = new HashSet<>();
        BigDecimal duplicateDeduction = BigDecimal.ZERO;
        BigDecimal consumablesDeduction = BigDecimal.ZERO;
        BigDecimal roomExcessDeduction = BigDecimal.ZERO;

        List<BillLineItemDto> sourceItems = packet.getLineItems() != null ? packet.getLineItems() : List.of();
        for (BillLineItemDto item : sourceItems) {
            String descLower = item.description() != null ? item.description().toLowerCase(Locale.ROOT) : "";
            String cat = item.category() != null ? item.category().toUpperCase(Locale.ROOT) : "OTHER";
            String signature = normalize(item.code()) + "|" + normalize(item.description()) + "|"
                    + normalize(item.serviceDate()) + "|" + item.amount().setScale(2, RoundingMode.HALF_UP);

            if (!seenLineSignatures.add(signature)) {
                duplicateDeduction = duplicateDeduction.add(item.amount());
                auditedLines.add(new BillLineItemDto(
                        item.code(), item.description(), cat, item.quantity(), item.unitPrice(),
                        item.amount(), item.serviceDate(), false, "Duplicate charge on same service date"
                ));
                findings.add(finding(claim.getId(), FindingCategory.BILLING_ANOMALY, FindingSeverity.CRITICAL,
                        "Duplicate bill line item detected: " + item.description(),
                        String.format(Locale.US, "Line item '%s' (%s) for %s on %s appears multiple times in the itemized bill.",
                                item.description(), item.code(), formatInr(item.amount()), nonNull(item.serviceDate(), "same date")),
                        "Billing Integrity Audit",
                        "Duplicate billing of identical diagnostic or service codes on the same date is non-payable.",
                        0.98));
                continue;
            }

            boolean isConsumable = "CONSUMABLE".equals(cat)
                    || NON_PAYABLE_KEYWORDS.stream().anyMatch(descLower::contains);
            if (isConsumable) {
                consumablesDeduction = consumablesDeduction.add(item.amount());
                auditedLines.add(new BillLineItemDto(
                        item.code(), item.description(), cat, item.quantity(), item.unitPrice(),
                        item.amount(), item.serviceDate(), false, "Non-payable consumable (Clause 5.1)"
                ));
                continue;
            }

            if ("ROOM".equals(cat) && item.unitPrice() != null && item.unitPrice().compareTo(ROOM_RENT_DAILY_CAP) > 0) {
                BigDecimal excessPerDay = item.unitPrice().subtract(ROOM_RENT_DAILY_CAP);
                BigDecimal lineExcess = excessPerDay.multiply(BigDecimal.valueOf(Math.max(1, item.quantity())));
                roomExcessDeduction = roomExcessDeduction.add(lineExcess);
                auditedLines.add(new BillLineItemDto(
                        item.code(), item.description(), cat, item.quantity(), item.unitPrice(),
                        item.amount(), item.serviceDate(), true,
                        "Exceeds " + formatInr(ROOM_RENT_DAILY_CAP) + "/day cap by " + formatInr(lineExcess) + " (Clause 3.4)"
                ));
                continue;
            }

            if ("ICU".equals(cat) && item.unitPrice() != null && item.unitPrice().compareTo(ICU_DAILY_CAP) > 0) {
                BigDecimal excessPerDay = item.unitPrice().subtract(ICU_DAILY_CAP);
                BigDecimal lineExcess = excessPerDay.multiply(BigDecimal.valueOf(Math.max(1, item.quantity())));
                roomExcessDeduction = roomExcessDeduction.add(lineExcess);
                auditedLines.add(new BillLineItemDto(
                        item.code(), item.description(), cat, item.quantity(), item.unitPrice(),
                        item.amount(), item.serviceDate(), true,
                        "Exceeds " + formatInr(ICU_DAILY_CAP) + "/day ICU cap by " + formatInr(lineExcess) + " (Clause 3.5)"
                ));
                continue;
            }

            auditedLines.add(new BillLineItemDto(
                    item.code(), item.description(), cat, item.quantity(), item.unitPrice(),
                    item.amount(), item.serviceDate(), true, null
            ));
        }

        if (roomExcessDeduction.compareTo(BigDecimal.ZERO) == 0
                && packet.getRoomRatePerDay() != null
                && packet.getRoomRatePerDay().compareTo(ROOM_RENT_DAILY_CAP) > 0) {
            int days = packet.getRoomDays() != null ? packet.getRoomDays() : computeLosDays(claim);
            roomExcessDeduction = packet.getRoomRatePerDay().subtract(ROOM_RENT_DAILY_CAP)
                    .multiply(BigDecimal.valueOf(Math.max(1, days)));
        }

        if (consumablesDeduction.compareTo(BigDecimal.ZERO) > 0) {
            PolicyClause c51 = clause("Clause 5.1");
            findings.add(finding(claim.getId(), FindingCategory.BILLING_ANOMALY, FindingSeverity.WARNING,
                    "Non-payable consumables deducted (" + formatInr(consumablesDeduction) + ")",
                    "Disposable hygiene/administrative consumables totaling "
                            + formatInr(consumablesDeduction) + " were moved to patient payable.",
                    c51.citation(), c51.clauseText(), 0.97));
        }

        if (roomExcessDeduction.compareTo(BigDecimal.ZERO) > 0) {
            PolicyClause c34 = clause("Clause 3.4");
            findings.add(finding(claim.getId(), FindingCategory.BILLING_ANOMALY, FindingSeverity.WARNING,
                    "Room rent exceeds policy sub-limit (" + formatInr(roomExcessDeduction) + " excess)",
                    "Room charges exceed the " + formatInr(ROOM_RENT_DAILY_CAP) + "/day standard private room cap. Excess of "
                            + formatInr(roomExcessDeduction) + " is deducted to patient responsibility.",
                    c34.citation(), c34.clauseText(), 0.96));
        }

        if (packet.getAdmissionDate() != null && packet.getBillStartDate() != null
                && (!packet.getAdmissionDate().equals(packet.getBillStartDate())
                || (packet.getDischargeDate() != null && packet.getBillEndDate() != null
                && !packet.getDischargeDate().equals(packet.getBillEndDate())))) {
            findings.add(finding(claim.getId(), FindingCategory.BILLING_ANOMALY, FindingSeverity.WARNING,
                    "Date mismatch between discharge summary and final bill",
                    "Discharge summary dates (" + packet.getAdmissionDate() + " to " + packet.getDischargeDate()
                            + ") do not match final bill period (" + packet.getBillStartDate() + " to " + packet.getBillEndDate() + ").",
                    "Clause 7.1 Mandatory Cashless Documentation",
                    clause("Clause 7.1").clauseText(), 0.95));
        }

        int actualLos = computeLosDays(claim);
        if (guideline != null && actualLos > 0) {
            if (actualLos > guideline.getExpectedLosDays()) {
                PolicyClause c82 = clause("Clause 8.2");
                if (packet.isComplicationJustification()) {
                    findings.add(finding(claim.getId(), FindingCategory.LOS_GUIDELINE, FindingSeverity.INFO,
                            "Extended stay clinically justified (" + actualLos + " vs. " + guideline.getExpectedLosDays() + " expected days)",
                            "Stay exceeded guideline for " + guideline.getProcedureName() + ", but complication/clinical justification was documented in the discharge summary.",
                            c82.citation(), c82.clauseText(), 0.91));
                } else {
                    findings.add(finding(claim.getId(), FindingCategory.LOS_GUIDELINE, FindingSeverity.WARNING,
                            "Extended Length of Stay (" + actualLos + " days vs. " + guideline.getExpectedLosDays() + " days guideline)",
                            "Actual stay of " + actualLos + " days for " + guideline.getProcedureName() + " (" + guideline.getProcedureCode()
                                    + ") exceeds expected guideline of " + guideline.getExpectedLosDays()
                                    + " days without documented complication or clinical justification.",
                            c82.citation(), c82.clauseText(), 0.94));
                }
            } else {
                findings.add(finding(claim.getId(), FindingCategory.LOS_GUIDELINE, FindingSeverity.INFO,
                        "Length of Stay within clinical guideline (" + actualLos + " / " + guideline.getExpectedLosDays() + " days)",
                        "Hospitalization duration aligns with clinical criteria for " + guideline.getProcedureName() + ".",
                        "Clause 8.2 Clinical Necessity & Extended Stay",
                        clause("Clause 8.2").clauseText(), 0.96));
            }
        }

        BigDecimal claimed = claim.getClaimedAmount() != null ? claim.getClaimedAmount() : BigDecimal.ZERO;
        BigDecimal totalItemDeductions = consumablesDeduction.add(roomExcessDeduction).add(duplicateDeduction);
        BigDecimal admissibleBeforeExclusion = claimed.subtract(totalItemDeductions).max(BigDecimal.ZERO);

        BigDecimal exclusionDeduction = BigDecimal.ZERO;
        if (fullExclusionTriggered) {
            exclusionDeduction = admissibleBeforeExclusion;
            admissibleBeforeExclusion = BigDecimal.ZERO;
        } else if (admissibleBeforeExclusion.compareTo(SeededPolicyCatalog.SUM_INSURED_LIMIT) > 0) {
            BigDecimal sumExcess = admissibleBeforeExclusion.subtract(SeededPolicyCatalog.SUM_INSURED_LIMIT);
            exclusionDeduction = sumExcess;
            admissibleBeforeExclusion = SeededPolicyCatalog.SUM_INSURED_LIMIT;
            PolicyClause c12 = clause("Clause 1.2");
            findings.add(finding(claim.getId(), FindingCategory.COVERAGE, FindingSeverity.WARNING,
                    "Annual Sum Insured Cap (" + formatInr(SeededPolicyCatalog.SUM_INSURED_LIMIT) + ") Applied",
                    "Admissible charges exceed the " + formatInr(SeededPolicyCatalog.SUM_INSURED_LIMIT) + " annual Sum Insured limit by " + formatInr(sumExcess) + ".",
                    c12.citation(), c12.clauseText(), 0.99));
        }

        BigDecimal coPay = BigDecimal.ZERO;
        if (claim.getNetworkStatus() == NetworkStatus.OUT_OF_NETWORK && admissibleBeforeExclusion.compareTo(BigDecimal.ZERO) > 0) {
            coPay = admissibleBeforeExclusion.multiply(OUT_OF_NETWORK_COPAY_RATE).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal approvedEstimate = admissibleBeforeExclusion.subtract(coPay).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal patientPayable = claimed.subtract(approvedEstimate).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        FinancialBreakdownDto breakdown = new FinancialBreakdownDto(
                claim.getCurrency(),
                claimed.setScale(2, RoundingMode.HALF_UP),
                consumablesDeduction.setScale(2, RoundingMode.HALF_UP),
                roomExcessDeduction.setScale(2, RoundingMode.HALF_UP),
                duplicateDeduction.setScale(2, RoundingMode.HALF_UP),
                exclusionDeduction.setScale(2, RoundingMode.HALF_UP),
                coPay.setScale(2, RoundingMode.HALF_UP),
                approvedEstimate,
                patientPayable,
                auditedLines
        );

        return new AuditResult(findings, breakdown, missingDocs);
    }

    public static String formatInr(BigDecimal amount) {
        BigDecimal val = (amount != null ? amount : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        boolean negative = val.signum() < 0;
        String[] parts = val.abs().toPlainString().split("\\.");
        String intPart = parts[0];
        String decPart = parts.length > 1 ? parts[1] : "00";
        String formattedInt;
        if (intPart.length() <= 3) {
            formattedInt = intPart;
        } else {
            String last3 = intPart.substring(intPart.length() - 3);
            String rest = intPart.substring(0, intPart.length() - 3);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < rest.length(); i++) {
                if (i > 0 && (rest.length() - i) % 2 == 0) {
                    sb.append(',');
                }
                sb.append(rest.charAt(i));
            }
            formattedInt = sb + "," + last3;
        }
        return (negative ? "-₹" : "₹") + formattedInt + "." + decPart;
    }

    private int computeLosDays(Claim claim) {
        if (claim.getAdmissionDate() == null || claim.getDischargeDate() == null) {
            return 0;
        }
        long days = ChronoUnit.DAYS.between(claim.getAdmissionDate(), claim.getDischargeDate());
        return (int) Math.max(1, days);
    }

    private PolicyClause clause(String num) {
        return policyCatalog.findByNumber(num)
                .orElse(new PolicyClause(num, "Policy Provision", "GENERAL", ""));
    }

    private RuleFinding finding(Long claimId, FindingCategory cat, FindingSeverity sev,
                                String title, String explanation, String citation,
                                String quotedText, double confidence) {
        RuleFinding rf = new RuleFinding();
        rf.setClaimId(claimId);
        rf.setCategory(cat);
        rf.setSeverity(sev);
        rf.setTitle(title);
        rf.setExplanation(explanation);
        rf.setPolicyClauseCitation(citation);
        rf.setQuotedClauseText(quotedText);
        rf.setConfidenceScore(confidence);
        return rf;
    }

    private String normalize(String s) {
        return s == null ? "" : s.trim().toLowerCase(Locale.ROOT);
    }

    private String nonNull(String s, String fallback) {
        return (s == null || s.isBlank()) ? fallback : s;
    }

    public record AuditResult(
            List<RuleFinding> findings,
            FinancialBreakdownDto breakdown,
            List<String> missingDocs
    ) {
    }
}
