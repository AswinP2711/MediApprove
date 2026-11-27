package com.mediapprove.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mediapprove.domain.*;
import com.mediapprove.dto.*;
import com.mediapprove.policy.PolicyClause;
import com.mediapprove.policy.SeededPolicyCatalog;
import com.mediapprove.service.ClaimAuditEngine;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class MockHeuristicAiClient implements AiExtractionClient {

    private final ObjectMapper objectMapper;

    public MockHeuristicAiClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public DocumentExtractionResult extractDocument(
            String fileName,
            String contentType,
            DocumentType docType,
            String extractedText,
            byte[] rawBytes) {
        String lowerName = fileName != null ? fileName.toLowerCase(Locale.ROOT) : "";
        boolean isImage = (contentType != null && contentType.startsWith("image/"))
                || lowerName.endsWith(".png") || lowerName.endsWith(".jpg")
                || lowerName.endsWith(".jpeg") || lowerName.endsWith(".webp");

        if (isImage && (extractedText == null || extractedText.isBlank())) {
            return simulateVisionOcr(fileName, docType);
        }

        String text = extractedText != null ? extractedText.trim() : "";
        if ((lowerName.endsWith(".json") || text.startsWith("{")) && !text.isBlank()) {
            try {
                return parseJsonDocument(fileName, text);
            } catch (Exception ignored) {
                // Fall through to text parser
            }
        }

        ExtractedPacketData data = parseKeyValueText(fileName, text);
        double conf = data.getFields().isEmpty() ? 0.65
                : data.getFields().stream().mapToDouble(ExtractedFieldDto::confidence).average().orElse(0.88);
        data.setOverallConfidence(round2(conf));

        return new DocumentExtractionResult(
                data,
                text,
                toJson(data),
                round2(conf),
                "OFFLINE_HEURISTIC"
        );
    }

    @Override
    public List<ClauseMatchResult> mapFactsToPolicyClauses(ExtractedPacketData packet, List<PolicyClause> clauses) {
        List<ClauseMatchResult> results = new ArrayList<>();
        for (PolicyClause clause : clauses) {
            switch (clause.clauseNumber()) {
                case "Clause 1.2" -> results.add(new ClauseMatchResult(
                        clause.clauseNumber(), clause.title(), clause.clauseText(),
                        "COVERED",
                        "Policy " + nonNull(packet.getPolicyNumber(), "on file") + " is active within the ₹5,00,000 annual sum insured.",
                        0.96
                ));
                case "Clause 2.1" -> {
                    boolean waitingViolation = packet.getPolicyAgeMonths() != null && packet.getPolicyAgeMonths() < 24
                            && isScheduledWaitingProcedure(packet.getProcedureCode(), packet.getDiagnosis());
                    boolean initialViolation = packet.getPolicyAgeMonths() != null && packet.getPolicyAgeMonths() < 1;
                    if (waitingViolation || initialViolation) {
                        results.add(new ClauseMatchResult(
                                clause.clauseNumber(), clause.title(), clause.clauseText(),
                                "EXCLUSION_RISK",
                                "Policy tenure (" + packet.getPolicyAgeMonths() + " months) falls inside the waiting period for "
                                        + nonNull(packet.getDiagnosis(), packet.getProcedureCode()) + ".",
                                0.93
                        ));
                    } else {
                        results.add(new ClauseMatchResult(
                                clause.clauseNumber(), clause.title(), clause.clauseText(),
                                "PASS",
                                "Policy tenure satisfies waiting period requirements.",
                                0.92
                        ));
                    }
                }
                case "Clause 3.4" -> {
                    if (packet.getRoomRatePerDay() != null && packet.getRoomRatePerDay().compareTo(SeededPolicyCatalog.DAILY_ROOM_RENT_CAP) > 0) {
                        results.add(new ClauseMatchResult(
                                clause.clauseNumber(), clause.title(), clause.clauseText(),
                                "PARTIAL_SUBLIMIT",
                                "Billed room rate of " + ClaimAuditEngine.formatInr(packet.getRoomRatePerDay())
                                        + "/day exceeds the ₹5,000.00/day private room cap.",
                                0.95
                        ));
                    } else if (packet.getRoomRatePerDay() != null) {
                        results.add(new ClauseMatchResult(
                                clause.clauseNumber(), clause.title(), clause.clauseText(),
                                "PASS",
                                "Billed room rate of " + ClaimAuditEngine.formatInr(packet.getRoomRatePerDay())
                                        + "/day is within the ₹5,000.00/day limit.",
                                0.95
                        ));
                    }
                }
                case "Clause 4.2" -> {
                    if (packet.isPreExistingMentioned() && packet.getPolicyAgeMonths() != null && packet.getPolicyAgeMonths() < 36) {
                        results.add(new ClauseMatchResult(
                                clause.clauseNumber(), clause.title(), clause.clauseText(),
                                "EXCLUSION_RISK",
                                "Clinical notes indicate pre-existing history with policy tenure of " + packet.getPolicyAgeMonths() + " months (< 36 months).",
                                0.87
                        ));
                    }
                }
                case "Clause 6.3" -> results.add(new ClauseMatchResult(
                        clause.clauseNumber(), clause.title(), clause.clauseText(),
                        packet.getNetworkStatus() == NetworkStatus.IN_NETWORK ? "COVERED" : "OUT_OF_NETWORK",
                        packet.getNetworkStatus() == NetworkStatus.IN_NETWORK
                                ? nonNull(packet.getHospitalName(), "Hospital") + " is an empaneled in-network provider eligible for cashless settlement."
                                : nonNull(packet.getHospitalName(), "Hospital") + " is out-of-network; 20% co-pay applies under Clause 5.4.",
                        0.94
                ));
                default -> {
                    // Handled deterministically when billing/docs/LOS triggers apply
                }
            }
        }
        return results;
    }

    @Override
    public String generatePlainLanguageSummary(Claim claim, List<RuleFinding> findings, FinancialBreakdownDto breakdown) {
        StringBuilder sb = new StringBuilder();
        String patient = nonNull(claim.getPatientName(), "the patient");
        String proc = nonNull(claim.getDiagnosis(), nonNull(claim.getProcedureCode(), "hospitalization"));

        switch (claim.getStatus()) {
            case APPROVED -> sb.append("Good news: the cashless claim for ").append(patient)
                    .append(" (").append(proc).append(") has been approved. ");
            case NEEDS_INFO -> sb.append("This claim is paused because additional hospital paperwork is needed for ")
                    .append(patient).append(" (").append(proc).append("). ");
            case UNDER_REVIEW -> sb.append("This claim for ").append(patient)
                    .append(" (").append(proc).append(") is under insurer reviewer verification. ");
            case REJECTED -> sb.append("This cashless claim for ").append(patient)
                    .append(" (").append(proc).append(") was declined based on policy review. ");
            default -> sb.append("Claim submitted for ").append(patient).append(". ");
        }

        if (claim.getPendingAction() != null && !claim.getPendingAction().isBlank()) {
            sb.append("Current next step (").append(claim.getCurrentOwner().name().replace('_', ' '))
                    .append("): ").append(claim.getPendingAction()).append(". ");
        }

        if (breakdown != null && breakdown.claimedAmount() != null) {
            sb.append("Out of ").append(ClaimAuditEngine.formatInr(breakdown.claimedAmount()))
                    .append(" claimed, the estimated covered insurer amount is ")
                    .append(ClaimAuditEngine.formatInr(breakdown.approvedEstimateAmount()))
                    .append(" and estimated patient responsibility is ")
                    .append(ClaimAuditEngine.formatInr(breakdown.patientPayableAmount()))
                    .append(".");
        }

        long flagged = findings.stream().filter(f -> f.getSeverity() != FindingSeverity.INFO).count();
        if (flagged > 0) {
            sb.append(" Key review flags (").append(flagged).append("): ");
            findings.stream()
                    .filter(f -> f.getSeverity() != FindingSeverity.INFO)
                    .limit(2)
                    .forEach(f -> sb.append(f.getTitle()).append(" [").append(nonNull(f.getPolicyClauseCitation(), f.getCategory().name())).append("]; "));
        }
        return sb.toString().trim();
    }

    private DocumentExtractionResult simulateVisionOcr(String fileName, DocumentType docType) {
        String ocrText = """
                [Vision OCR Simulated Output for %s]
                Patient Name: Kavita Nair
                Policy Number: POL-2025-88412
                Hospital Name: CityCare Heart & Ortho Institute
                Network Status: IN_NETWORK
                Diagnosis: Acute Appendicitis
                Procedure Code: PROC-APP-04
                Admission Date: 2026-10-10
                Discharge Date: 2026-10-13
                Bill Period: 2026-10-10 to 2026-10-13
                Policy Age Months: 30
                Room Rate Per Day: 4500.00
                LINE_ITEM | ROOM-PVT | Private Room Ward (3 days) | ROOM | 3 | 4500.00 | 13500.00 | 2026-10-10
                LINE_ITEM | SURG-APP | Laparoscopic Appendectomy Package | PROCEDURE | 1 | 48000.00 | 48000.00 | 2026-10-11
                LINE_ITEM | CONS-KIT | Admission & Hygiene Kit | CONSUMABLE | 1 | 1200.00 | 1200.00 | 2026-10-10
                Total Claimed: 62700.00
                """.formatted(fileName);

        ExtractedPacketData data = parseKeyValueText(fileName, ocrText);
        List<ExtractedFieldDto> adjusted = data.getFields().stream()
                .map(f -> new ExtractedFieldDto(f.fieldName(), f.value(), Math.min(f.confidence(), 0.76), f.sourceSnippet(), f.documentName()))
                .toList();
        data.setFields(new ArrayList<>(adjusted));
        data.setOverallConfidence(0.76);

        return new DocumentExtractionResult(
                data,
                ocrText.trim(),
                toJson(data),
                0.76,
                "VISION_OCR_SIMULATED"
        );
    }

    private DocumentExtractionResult parseJsonDocument(String fileName, String text) throws Exception {
        JsonNode root = objectMapper.readTree(text);
        ExtractedPacketData data = new ExtractedPacketData();
        List<ExtractedFieldDto> fields = new ArrayList<>();

        setIfPresent(root, "patientName", v -> { data.setPatientName(v); fields.add(field("patientName", v, 0.96, "\"patientName\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "policyNumber", v -> { data.setPolicyNumber(v); fields.add(field("policyNumber", v, 0.97, "\"policyNumber\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "hospitalName", v -> { data.setHospitalName(v); fields.add(field("hospitalName", v, 0.95, "\"hospitalName\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "diagnosis", v -> { data.setDiagnosis(v); fields.add(field("diagnosis", v, 0.93, "\"diagnosis\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "procedureCode", v -> { data.setProcedureCode(v); fields.add(field("procedureCode", v, 0.95, "\"procedureCode\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "networkStatus", v -> data.setNetworkStatus("OUT_OF_NETWORK".equalsIgnoreCase(v) ? NetworkStatus.OUT_OF_NETWORK : NetworkStatus.IN_NETWORK));
        setIfPresent(root, "admissionDate", v -> { data.setAdmissionDate(LocalDate.parse(v)); fields.add(field("admissionDate", v, 0.97, "\"admissionDate\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "dischargeDate", v -> { data.setDischargeDate(LocalDate.parse(v)); fields.add(field("dischargeDate", v, 0.97, "\"dischargeDate\": \"" + v + "\"", fileName)); });
        setIfPresent(root, "billStartDate", v -> data.setBillStartDate(LocalDate.parse(v)));
        setIfPresent(root, "billEndDate", v -> data.setBillEndDate(LocalDate.parse(v)));
        if (root.has("policyAgeMonths")) data.setPolicyAgeMonths(root.get("policyAgeMonths").asInt());
        if (root.has("preExistingMentioned")) data.setPreExistingMentioned(root.get("preExistingMentioned").asBoolean());
        if (root.has("complicationJustification")) data.setComplicationJustification(root.get("complicationJustification").asBoolean());
        if (root.has("roomDays")) data.setRoomDays(root.get("roomDays").asInt());
        if (root.has("roomRatePerDay")) data.setRoomRatePerDay(new BigDecimal(root.get("roomRatePerDay").asText()));
        if (root.has("claimedAmount")) {
            BigDecimal amt = new BigDecimal(root.get("claimedAmount").asText());
            data.setClaimedAmount(amt);
            fields.add(field("claimedAmount", amt.toPlainString(), 0.97, "\"claimedAmount\": " + amt, fileName));
        }

        if (root.has("lineItems") && root.get("lineItems").isArray()) {
            List<BillLineItemDto> items = new ArrayList<>();
            for (JsonNode item : root.get("lineItems")) {
                items.add(new BillLineItemDto(
                        item.path("code").asText("ITEM"),
                        item.path("description").asText("Hospital Charge"),
                        item.path("category").asText("OTHER"),
                        item.path("quantity").asInt(1),
                        new BigDecimal(item.path("unitPrice").asText("0")),
                        new BigDecimal(item.path("amount").asText("0")),
                        item.path("serviceDate").asText(""),
                        true,
                        null
                ));
            }
            data.setLineItems(items);
        }

        data.setFields(fields);
        data.setOverallConfidence(0.95);
        return new DocumentExtractionResult(data, text, toJson(data), 0.95, "STRUCTURED_JSON");
    }

    private ExtractedPacketData parseKeyValueText(String fileName, String text) {
        ExtractedPacketData data = new ExtractedPacketData();
        List<ExtractedFieldDto> fields = new ArrayList<>();
        List<BillLineItemDto> items = new ArrayList<>();

        extractRegex(text, "(?im)^Patient(?:\\s*Name)?\\s*:\\s*(.+)$").ifPresent(m -> {
            data.setPatientName(m.val());
            fields.add(field("patientName", m.val(), 0.95, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Policy(?:\\s*Number|\\s*No)?\\s*:\\s*(.+)$").ifPresent(m -> {
            data.setPolicyNumber(m.val());
            fields.add(field("policyNumber", m.val(), 0.96, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Hospital(?:\\s*Name)?\\s*:\\s*(.+)$").ifPresent(m -> {
            data.setHospitalName(m.val());
            fields.add(field("hospitalName", m.val(), 0.94, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Network(?:\\s*Status)?\\s*:\\s*(.+)$").ifPresent(m -> {
            data.setNetworkStatus(m.val().toUpperCase(Locale.ROOT).contains("OUT") ? NetworkStatus.OUT_OF_NETWORK : NetworkStatus.IN_NETWORK);
            fields.add(field("networkStatus", data.getNetworkStatus().name(), 0.93, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Diagnosis\\s*:\\s*(.+)$").ifPresent(m -> {
            data.setDiagnosis(m.val());
            fields.add(field("diagnosis", m.val(), 0.92, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Procedure\\s*Code\\s*:\\s*([A-Z0-9-]+)").ifPresent(m -> {
            data.setProcedureCode(m.val());
            fields.add(field("procedureCode", m.val(), 0.94, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Admission\\s*Date\\s*:\\s*(\\d{4}-\\d{2}-\\d{2})").ifPresent(m -> {
            data.setAdmissionDate(LocalDate.parse(m.val()));
            fields.add(field("admissionDate", m.val(), 0.96, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Discharge\\s*Date\\s*:\\s*(\\d{4}-\\d{2}-\\d{2})").ifPresent(m -> {
            data.setDischargeDate(LocalDate.parse(m.val()));
            fields.add(field("dischargeDate", m.val(), 0.96, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Bill\\s*(?:Period|Dates)\\s*:\\s*(\\d{4}-\\d{2}-\\d{2})\\s*(?:to|-)\\s*(\\d{4}-\\d{2}-\\d{2})").ifPresent(m -> {
            Pattern p = Pattern.compile("(\\d{4}-\\d{2}-\\d{2})\\s*(?:to|-)\\s*(\\d{4}-\\d{2}-\\d{2})");
            Matcher mat = p.matcher(m.line());
            if (mat.find()) {
                data.setBillStartDate(LocalDate.parse(mat.group(1)));
                data.setBillEndDate(LocalDate.parse(mat.group(2)));
                fields.add(field("billPeriod", mat.group(1) + " to " + mat.group(2), 0.91, m.line(), fileName));
            }
        });
        extractRegex(text, "(?im)^Policy\\s*Age\\s*Months\\s*:\\s*(\\d+)").ifPresent(m -> {
            data.setPolicyAgeMonths(Integer.parseInt(m.val()));
            fields.add(field("policyAgeMonths", m.val() + " months", 0.92, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Room\\s*Rate(?:\\s*Per\\s*Day)?\\s*:\\s*(?:₹|INR|Rs\\.?|\\$)?\\s*([0-9,]+(?:\\.[0-9]+)?)").ifPresent(m -> {
            BigDecimal rate = new BigDecimal(m.val().replace(",", ""));
            data.setRoomRatePerDay(rate);
            fields.add(field("roomRatePerDay", "₹" + rate.toPlainString(), 0.94, m.line(), fileName));
        });
        extractRegex(text, "(?im)^Room\\s*Days\\s*:\\s*(\\d+)").ifPresent(m ->
                data.setRoomDays(Integer.parseInt(m.val()))
        );
        extractRegex(text, "(?im)^Total\\s*(?:Claimed|Bill|Amount)\\s*:\\s*(?:₹|INR|Rs\\.?|\\$)?\\s*([0-9,]+(?:\\.[0-9]+)?)").ifPresent(m -> {
            BigDecimal amt = new BigDecimal(m.val().replace(",", ""));
            data.setClaimedAmount(amt);
            fields.add(field("claimedAmount", "₹" + amt.toPlainString(), 0.95, m.line(), fileName));
        });

        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("pre-existing") || lower.contains("preexisting") || lower.contains("prior history of")) {
            data.setPreExistingMentioned(true);
        }
        if (lower.contains("complication") || lower.contains("hemodynamic instability") || lower.contains("post-op infection")
                || lower.contains("icu monitoring") || lower.contains("clinical justification")) {
            data.setComplicationJustification(true);
        }

        for (String line : text.split("\\r?\\n")) {
            if (line.trim().startsWith("LINE_ITEM")) {
                String[] parts = line.split("\\|");
                if (parts.length >= 7) {
                    String code = parts[1].trim();
                    String desc = parts[2].trim();
                    String cat = parts[3].trim().toUpperCase(Locale.ROOT);
                    int qty = Integer.parseInt(parts[4].trim());
                    BigDecimal unit = new BigDecimal(parts[5].trim().replace(",", ""));
                    BigDecimal amt = new BigDecimal(parts[6].trim().replace(",", ""));
                    String date = parts.length >= 8 ? parts[7].trim() : "";
                    items.add(new BillLineItemDto(code, desc, cat, qty, unit, amt, date, true, null));
                    if ("ROOM".equals(cat) && data.getRoomRatePerDay() == null) {
                        data.setRoomRatePerDay(unit);
                        data.setRoomDays(qty);
                    }
                }
            }
        }
        data.setLineItems(items);

        if ((data.getClaimedAmount() == null || data.getClaimedAmount().compareTo(BigDecimal.ZERO) == 0) && !items.isEmpty()) {
            BigDecimal sum = items.stream().map(BillLineItemDto::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            data.setClaimedAmount(sum);
            fields.add(field("claimedAmount", "₹" + sum.toPlainString(), 0.89, "Summed from " + items.size() + " itemized bill lines", fileName));
        }

        data.setFields(fields);
        return data;
    }

    private boolean isScheduledWaitingProcedure(String procedureCode, String diagnosis) {
        String combined = (nonNull(procedureCode, "") + " " + nonNull(diagnosis, "")).toLowerCase(Locale.ROOT);
        return combined.contains("ortho") || combined.contains("cat") || combined.contains("knee")
                || combined.contains("cataract") || combined.contains("chole") || combined.contains("hernia");
    }

    private void setIfPresent(JsonNode root, String field, java.util.function.Consumer<String> consumer) {
        if (root.has(field) && !root.get(field).isNull() && !root.get(field).asText().isBlank()) {
            consumer.accept(root.get(field).asText().trim());
        }
    }

    private ExtractedFieldDto field(String name, String value, double conf, String snippet, String doc) {
        return new ExtractedFieldDto(name, value, conf, snippet, doc);
    }

    private record RegexMatch(String val, String line) {
    }

    private Optional<RegexMatch> extractRegex(String text, String regex) {
        Matcher m = Pattern.compile(regex).matcher(text);
        if (m.find()) {
            return Optional.of(new RegexMatch(m.group(1).trim(), m.group(0).trim()));
        }
        return Optional.empty();
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "{}";
        }
    }

    private String nonNull(String s, String fallback) {
        return (s == null || s.isBlank()) ? fallback : s;
    }

    private double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }
}
