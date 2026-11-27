package com.mediapprove.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mediapprove.config.AiProperties;
import com.mediapprove.domain.Claim;
import com.mediapprove.domain.DocumentType;
import com.mediapprove.domain.RuleFinding;
import com.mediapprove.dto.ExtractedPacketData;
import com.mediapprove.dto.FinancialBreakdownDto;
import com.mediapprove.policy.PolicyClause;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
@Primary
public class HybridAiExtractionClient implements AiExtractionClient {

    private static final Logger log = LoggerFactory.getLogger(HybridAiExtractionClient.class);

    private final AiProperties aiProperties;
    private final MockHeuristicAiClient fallbackClient;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;

    public HybridAiExtractionClient(AiProperties aiProperties,
                                    MockHeuristicAiClient fallbackClient,
                                    ObjectMapper objectMapper) {
        this.aiProperties = aiProperties;
        this.fallbackClient = fallbackClient;
        this.objectMapper = objectMapper;
        this.restClient = RestClient.create();
    }

    @Override
    public DocumentExtractionResult extractDocument(String fileName, String contentType, DocumentType docType,
                                                    String extractedText, byte[] rawBytes) {
        if (!aiProperties.isLiveAiEnabled()) {
            return fallbackClient.extractDocument(fileName, contentType, docType, extractedText, rawBytes);
        }

        try {
            boolean isImage = contentType != null && contentType.toLowerCase(Locale.ROOT).startsWith("image/");
            String prompt = """
                    Extract structured cashless hospitalization claim JSON from this %s document (%s).
                    Return ONLY JSON matching keys: patientName, policyNumber, hospitalName, networkStatus (IN_NETWORK|OUT_OF_NETWORK),
                    diagnosis, procedureCode, admissionDate (YYYY-MM-DD), dischargeDate (YYYY-MM-DD), billStartDate, billEndDate,
                    policyAgeMonths (int), preExistingMentioned (bool), complicationJustification (bool), roomRatePerDay (number in INR),
                    claimedAmount (number in INR), lineItems ([{code,description,category,quantity,unitPrice,amount,serviceDate}]).
                    Document text:
                    %s
                    """.formatted(docType, fileName, extractedText != null ? extractedText : "[See attached image]");

            String jsonResponse = callLiveLlm(prompt, isImage ? rawBytes : null, contentType);
            String cleaned = stripCodeFences(jsonResponse);
            DocumentExtractionResult parsed = fallbackClient.extractDocument(fileName + ".json", "application/json", docType, cleaned, rawBytes);
            return new DocumentExtractionResult(
                    parsed.data(),
                    (extractedText != null && !extractedText.isBlank()) ? extractedText : "[Extracted via " + aiProperties.getProvider() + " Vision]",
                    parsed.structuredJson(),
                    parsed.confidence(),
                    "LIVE_" + aiProperties.getProvider().toUpperCase(Locale.ROOT)
            );
        } catch (Exception ex) {
            log.warn("Live AI extraction failed for {}; falling back to heuristic mode: {}", fileName, ex.getMessage());
            return fallbackClient.extractDocument(fileName, contentType, docType, extractedText, rawBytes);
        }
    }

    @Override
    public List<ClauseMatchResult> mapFactsToPolicyClauses(ExtractedPacketData packet, List<PolicyClause> clauses) {
        return fallbackClient.mapFactsToPolicyClauses(packet, clauses);
    }

    @Override
    public String generatePlainLanguageSummary(Claim claim, List<RuleFinding> findings, FinancialBreakdownDto breakdown) {
        if (!aiProperties.isLiveAiEnabled()) {
            return fallbackClient.generatePlainLanguageSummary(claim, findings, breakdown);
        }
        try {
            String prompt = """
                    Write a clear, concise 2-3 sentence plain-language claim status update for patient and hospital staff using Indian Rupees (₹ / INR).
                    Claim: %s, Patient: %s, Status: %s, Owner: %s, PendingAction: %s, Claimed: ₹%s, Covered: ₹%s, PatientOwed: ₹%s.
                    Findings count: %d.
                    """.formatted(
                    claim.getClaimNumber(), claim.getPatientName(), claim.getStatus(),
                    claim.getCurrentOwner(), claim.getPendingAction(),
                    claim.getClaimedAmount(), claim.getApprovedEstimateAmount(), claim.getPatientPayableAmount(),
                    findings.size()
            );
            String text = callLiveLlm(prompt, null, null);
            return (text != null && !text.isBlank()) ? text.trim() : fallbackClient.generatePlainLanguageSummary(claim, findings, breakdown);
        } catch (Exception ex) {
            log.warn("Live AI summary failed; using deterministic summary: {}", ex.getMessage());
            return fallbackClient.generatePlainLanguageSummary(claim, findings, breakdown);
        }
    }

    private String callLiveLlm(String prompt, byte[] imageBytes, String mimeType) throws Exception {
        String provider = aiProperties.getProvider() != null ? aiProperties.getProvider().toLowerCase(Locale.ROOT) : "gemini";
        if ("openai".equals(provider)) {
            String model = (aiProperties.getModel() != null && !aiProperties.getModel().isBlank()) ? aiProperties.getModel() : "gpt-4o-mini";
            Object contentPayload = (imageBytes != null && imageBytes.length > 0)
                    ? List.of(
                    Map.of("type", "text", "text", prompt),
                    Map.of("type", "image_url", "image_url", Map.of("url", "data:" + mimeType + ";base64," + Base64.getEncoder().encodeToString(imageBytes)))
            )
                    : prompt;

            String body = restClient.post()
                    .uri("https://api.openai.com/v1/chat/completions")
                    .header("Authorization", "Bearer " + aiProperties.getApiKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("model", model, "messages", List.of(Map.of("role", "user", "content", contentPayload))))
                    .retrieve()
                    .body(String.class);
            JsonNode root = objectMapper.readTree(body);
            return root.path("choices").get(0).path("message").path("content").asText();
        }

        String model = (aiProperties.getModel() != null && !aiProperties.getModel().isBlank()) ? aiProperties.getModel() : "gemini-2.5-flash";
        List<Object> parts = (imageBytes != null && imageBytes.length > 0)
                ? List.of(
                Map.of("text", prompt),
                Map.of("inline_data", Map.of("mime_type", mimeType != null ? mimeType : "image/png",
                        "data", Base64.getEncoder().encodeToString(imageBytes)))
        )
                : List.of(Map.of("text", prompt));

        String body = restClient.post()
                .uri("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + aiProperties.getApiKey())
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("contents", List.of(Map.of("parts", parts))))
                .retrieve()
                .body(String.class);
        JsonNode root = objectMapper.readTree(body);
        return root.path("candidates").get(0).path("content").path("parts").get(0).path("text").asText();
    }

    private String stripCodeFences(String s) {
        if (s == null) return "{}";
        String trimmed = s.trim();
        if (trimmed.startsWith("```")) {
            trimmed = trimmed.replaceAll("^```[a-zA-Z]*\\s*", "").replaceAll("\\s*```$", "");
        }
        return trimmed.trim();
    }
}
