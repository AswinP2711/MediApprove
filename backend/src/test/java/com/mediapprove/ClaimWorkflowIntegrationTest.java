package com.mediapprove;

import com.mediapprove.domain.ClaimDocument;
import com.mediapprove.domain.ClaimOwner;
import com.mediapprove.domain.ClaimStatus;
import com.mediapprove.domain.FindingCategory;
import com.mediapprove.dto.ClaimDetailDto;
import com.mediapprove.dto.ClaimSummaryDto;
import com.mediapprove.dto.DecisionRequest;
import com.mediapprove.repository.ClaimDocumentRepository;
import com.mediapprove.service.ClaimApplicationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ClaimWorkflowIntegrationTest {

    @Autowired
    private ClaimApplicationService claimService;

    @Autowired
    private ClaimDocumentRepository documentRepository;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void seededClaimsMatchAllFiveDemoScenarios() {
        List<ClaimSummaryDto> all = claimService.listClaims(null, null, null, null);
        assertThat(all).hasSizeGreaterThanOrEqualTo(5);

        ClaimDetailDto clm1001 = detailByNumber("CLM-1001");
        assertThat(clm1001.status()).isEqualTo(ClaimStatus.SUBMITTED);
        assertThat(clm1001.overallConfidence()).isGreaterThanOrEqualTo(0.90);
        assertThat(clm1001.currency()).isEqualTo("INR");
        assertThat(clm1001.approvedEstimateAmount()).isEqualByComparingTo(new BigDecimal("165000.00"));
        assertThat(clm1001.plainLanguageSummary()).contains("₹1,65,000.00");

        ClaimDetailDto clm1002 = detailByNumber("CLM-1002");
        assertThat(clm1002.status()).isEqualTo(ClaimStatus.NEEDS_INFO);
        assertThat(clm1002.currentOwner()).isEqualTo(ClaimOwner.HOSPITAL);
        assertThat(clm1002.findings()).anyMatch(f -> f.getCategory() == FindingCategory.MISSING_DOC);

        ClaimDetailDto clm1003 = detailByNumber("CLM-1003");
        assertThat(clm1003.status()).isEqualTo(ClaimStatus.UNDER_REVIEW);
        assertThat(clm1003.findings()).anyMatch(f -> f.getCategory() == FindingCategory.BILLING_ANOMALY
                && f.getTitle().contains("Duplicate"));
        assertThat(clm1003.findings()).anyMatch(f -> "Clause 3.4 Room Rent Sub-limit".equals(f.getPolicyClauseCitation()));
        assertThat(clm1003.financialBreakdown().currency()).isEqualTo("INR");
        assertThat(clm1003.financialBreakdown().duplicateChargeDeduction()).isEqualByComparingTo(new BigDecimal("6500.00"));
        assertThat(clm1003.financialBreakdown().roomRentExcessDeduction()).isEqualByComparingTo(new BigDecimal("7500.00"));
        assertThat(clm1003.financialBreakdown().nonPayableConsumablesDeduction()).isEqualByComparingTo(new BigDecimal("1850.00"));

        ClaimDetailDto clm1004 = detailByNumber("CLM-1004");
        assertThat(clm1004.status()).isEqualTo(ClaimStatus.UNDER_REVIEW);
        assertThat(clm1004.findings()).anyMatch(f -> "Clause 2.1 Waiting Period".equals(f.getPolicyClauseCitation()));

        ClaimDetailDto clm1005 = detailByNumber("CLM-1005");
        assertThat(clm1005.status()).isEqualTo(ClaimStatus.UNDER_REVIEW);
        assertThat(clm1005.findings()).anyMatch(f -> f.getCategory() == FindingCategory.LOS_GUIDELINE);
    }

    @Test
    void uploadPacketAndReviewerDecisionTransitionsWorkEndToEnd() throws Exception {
        MockMultipartFile discharge = new MockMultipartFile(
                "files", "discharge_summary.txt", "text/plain",
                """
                Patient Name: Test Patient
                Policy Number: POL-2022-90001
                Hospital Name: City General
                Network Status: IN_NETWORK
                Diagnosis: Acute Appendicitis
                Procedure Code: PROC-APP-04
                Admission Date: 2026-11-01
                Discharge Date: 2026-11-03
                Policy Age Months: 30
                """.getBytes(StandardCharsets.UTF_8));

        ClaimDetailDto created = claimService.uploadAndProcess(null, List.of(discharge), List.of("DISCHARGE_SUMMARY"));
        assertThat(created.status()).isEqualTo(ClaimStatus.NEEDS_INFO);
        assertThat(created.currentOwner()).isEqualTo(ClaimOwner.HOSPITAL);

        MockMultipartFile bill = new MockMultipartFile(
                "files", "final_bill.txt", "text/plain",
                """
                Bill Period: 2026-11-01 to 2026-11-03
                Room Rate Per Day: 4500.00
                LINE_ITEM | ROOM-1 | Private Room | ROOM | 2 | 4500.00 | 9000.00 | 2026-11-01
                LINE_ITEM | SURG-1 | Appendectomy | PROCEDURE | 1 | 45000.00 | 45000.00 | 2026-11-02
                Total Claimed: 54000.00
                """.getBytes(StandardCharsets.UTF_8));

        ClaimDetailDto completed = claimService.uploadAndProcess(created.id(), List.of(bill), List.of("FINAL_BILL"));
        assertThat(completed.status()).isEqualTo(ClaimStatus.SUBMITTED);
        assertThat(completed.approvedEstimateAmount()).isEqualByComparingTo(new BigDecimal("54000.00"));

        assertThatThrownBy(() -> claimService.decideClaim(completed.id(), new DecisionRequest("QUERY_HOSPITAL", "", null)))
                .isInstanceOf(IllegalArgumentException.class);

        ClaimDetailDto queried = claimService.decideClaim(
                completed.id(),
                new DecisionRequest("QUERY_HOSPITAL", "Please clarify pre-op lab date.", null)
        );
        assertThat(queried.status()).isEqualTo(ClaimStatus.NEEDS_INFO);
        assertThat(queried.currentOwner()).isEqualTo(ClaimOwner.HOSPITAL);

        ClaimDetailDto approved = claimService.decideClaim(
                completed.id(),
                new DecisionRequest("APPROVE", "Clarification verified; approved.", null)
        );
        assertThat(approved.status()).isEqualTo(ClaimStatus.APPROVED);
        assertThat(approved.currentOwner()).isEqualTo(ClaimOwner.PATIENT);
        assertThat(approved.auditLogs()).hasSizeGreaterThanOrEqualTo(5);
    }

    @Test
    void restEndpointsReturnPolicyClausesGuidelinesAndSamples() throws Exception {
        mockMvc.perform(get("/api/claims"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].claimNumber").exists());

        mockMvc.perform(get("/api/claims/policy-clauses"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(10));

        mockMvc.perform(get("/api/claims/guidelines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6));

        mockMvc.perform(get("/api/claims/sample-packets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));
    }

    @Test
    void documentDeleteReplaceAndFieldEditsTriggerReEvaluationAndTerminalGuard() throws Exception {
        MockMultipartFile discharge = new MockMultipartFile(
                "files", "discharge_summary.txt", "text/plain",
                """
                Patient Name: Kavya Menon
                Policy Number: POL-2023-33210
                Hospital Name: MetroHealth Hospital
                Network Status: IN_NETWORK
                Diagnosis: Acute Appendicitis
                Procedure Code: PROC-APP-04
                Admission Date: 2026-11-01
                Discharge Date: 2026-11-06
                Policy Age Months: 36
                """.getBytes(StandardCharsets.UTF_8));

        MockMultipartFile badBill = new MockMultipartFile(
                "files", "wrong_bill.txt", "text/plain",
                """
                Bill Period: 2026-11-01 to 2026-11-06
                Room Rate Per Day: 7500.00
                LINE_ITEM | ROOM-DLX | Deluxe Room (5 days) | ROOM | 5 | 7500.00 | 37500.00 | 2026-11-01
                LINE_ITEM | SURG-1 | Appendectomy | PROCEDURE | 1 | 45000.00 | 45000.00 | 2026-11-02
                Total Claimed: 82500.00
                """.getBytes(StandardCharsets.UTF_8));

        ClaimDetailDto created = claimService.uploadAndProcess(
                null, List.of(discharge, badBill), List.of("DISCHARGE_SUMMARY", "FINAL_BILL"));
        assertThat(created.status()).isEqualTo(ClaimStatus.UNDER_REVIEW);
        Long billDocId = created.documents().stream()
                .filter(d -> "wrong_bill.txt".equals(d.getFileName()))
                .findFirst().orElseThrow().getId();

        // Attach a local temp file path to verify disk deletion on DELETE
        Path tempFile = Files.createTempFile("mediapprove-doc-", ".txt");
        Files.writeString(tempFile, "temp-doc-content");
        ClaimDocument storedDoc = documentRepository.findById(billDocId).orElseThrow();
        storedDoc.setStoragePath(tempFile.toString());
        documentRepository.save(storedDoc);

        // 1. Delete wrong bill -> removes local file, clears bill data, sets NEEDS_INFO, logs DOCUMENT_REMOVED
        mockMvc.perform(delete("/api/claims/{claimId}/documents/{docId}", created.id(), billDocId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NEEDS_INFO"))
                .andExpect(jsonPath("$.currentOwner").value("HOSPITAL"))
                .andExpect(jsonPath("$.documents.length()").value(1));
        assertThat(Files.exists(tempFile)).isFalse();
        assertThat(claimService.getClaimDetail(created.id()).auditLogs())
                .anyMatch(a -> "DOCUMENT_REMOVED".equals(a.getAction()));

        // 2. Add clean bill via POST /{claimId}/documents -> logs DOCUMENT_ADDED, transitions out of NEEDS_INFO
        MockMultipartFile cleanBill = new MockMultipartFile(
                "files", "clean_bill.txt", "text/plain",
                """
                Bill Period: 2026-11-01 to 2026-11-03
                Room Rate Per Day: 4500.00
                LINE_ITEM | ROOM-PVT | Private Room (2 days) | ROOM | 2 | 4500.00 | 9000.00 | 2026-11-01
                LINE_ITEM | SURG-1 | Appendectomy | PROCEDURE | 1 | 45000.00 | 45000.00 | 2026-11-02
                Total Claimed: 54000.00
                """.getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/claims/{claimId}/documents", created.id())
                        .file(cleanBill)
                        .param("docTypes", "FINAL_BILL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documents.length()").value(2))
                .andExpect(jsonPath("$.claimedAmount").value(54000.0))
                .andExpect(jsonPath("$.currency").value("INR"));
        assertThat(claimService.getClaimDetail(created.id()).auditLogs())
                .anyMatch(a -> "DOCUMENT_ADDED".equals(a.getAction()));

        // 3. Edit extracted fields (fix misread dischargeDate to within 3-day guideline & update claimedAmount) -> logs FIELDS_EDITED
        mockMvc.perform(patch("/api/claims/{claimId}/extracted-fields", created.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "dischargeDate": "2026-11-03",
                                  "claimedAmount": 54000.00
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dischargeDate").value("2026-11-03"))
                .andExpect(jsonPath("$.claimedAmount").value(54000.0))
                .andExpect(jsonPath("$.status").value("SUBMITTED"));
        assertThat(claimService.getClaimDetail(created.id()).auditLogs())
                .anyMatch(a -> "FIELDS_EDITED".equals(a.getAction()));

        // 4. Approve claim -> terminal guard blocks DELETE with 409 Conflict
        claimService.decideClaim(created.id(), new DecisionRequest("APPROVE", "Verified.", null));
        Long anyDocId = claimService.getClaimDetail(created.id()).documents().get(0).getId();

        mockMvc.perform(delete("/api/claims/{claimId}/documents/{docId}", created.id(), anyDocId))
                .andExpect(status().isConflict());
    }

    private ClaimDetailDto detailByNumber(String claimNumber) {
        return claimService.listClaims(null, null, null, claimNumber).stream()
                .filter(c -> claimNumber.equals(c.claimNumber()))
                .findFirst()
                .map(c -> claimService.getClaimDetail(c.id()))
                .orElseThrow();
    }
}
