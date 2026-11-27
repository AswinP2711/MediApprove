package com.mediapprove.seed;

import com.mediapprove.ai.AiExtractionClient;
import com.mediapprove.ai.DocumentExtractionResult;
import com.mediapprove.domain.*;
import com.mediapprove.repository.*;
import com.mediapprove.service.ClaimApplicationService;
import com.mediapprove.service.ClaimWorkflowService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Component
public class DemoDataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataInitializer.class);

    private final GuidelineEntryRepository guidelineRepository;
    private final ClaimRepository claimRepository;
    private final ClaimDocumentRepository documentRepository;
    private final AiExtractionClient aiClient;
    private final ClaimApplicationService claimApplicationService;
    private final ClaimWorkflowService workflowService;

    public DemoDataInitializer(GuidelineEntryRepository guidelineRepository,
                               ClaimRepository claimRepository,
                               ClaimDocumentRepository documentRepository,
                               AiExtractionClient aiClient,
                               ClaimApplicationService claimApplicationService,
                               ClaimWorkflowService workflowService) {
        this.guidelineRepository = guidelineRepository;
        this.claimRepository = claimRepository;
        this.documentRepository = documentRepository;
        this.aiClient = aiClient;
        this.claimApplicationService = claimApplicationService;
        this.workflowService = workflowService;
    }

    @Override
    public void run(String... args) {
        seedGuidelines();
        if (claimRepository.count() == 0) {
            seedClaims();
            log.info("Seeded 5 demo cashless claims (CLM-1001 .. CLM-1005) and 6 clinical guidelines (INR).");
        }
    }

    private void seedGuidelines() {
        List<GuidelineEntry> entries = List.of(
                new GuidelineEntry("PROC-CARD-01", "Coronary Angioplasty (PTCA)", 3, new BigDecimal("180000.00"),
                        "Expected 2-3 inpatient days including post-cath telemetry; extended stay requires arrhythmia, bleeding, or hemodynamic instability documentation."),
                new GuidelineEntry("PROC-ORTHO-02", "Total Knee Replacement", 5, new BigDecimal("220000.00"),
                        "Expected 4-5 inpatient days with early mobilization; subject to 24-month waiting period under Clause 2.1."),
                new GuidelineEntry("PROC-GEN-03", "Laparoscopic Cholecystectomy", 3, new BigDecimal("85000.00"),
                        "Expected 2-3 inpatient days; stay beyond 3 days requires documented bile leak, conversion to open surgery, or post-op infection."),
                new GuidelineEntry("PROC-APP-04", "Laparoscopic Appendectomy", 3, new BigDecimal("65000.00"),
                        "Expected 2-3 days for uncomplicated appendicitis; perforated/gangrenous findings justify up to 5 days."),
                new GuidelineEntry("PROC-CAT-05", "Phaco Cataract Surgery", 1, new BigDecimal("35000.00"),
                        "Day-care or 1-day stay; subject to 24-month scheduled waiting period under Clause 2.1."),
                new GuidelineEntry("PROC-MAT-06", "Cesarean / Normal Delivery", 3, new BigDecimal("75000.00"),
                        "Expected 2-3 days post-delivery unless maternal or neonatal complications are recorded.")
        );
        guidelineRepository.saveAll(entries);
    }

    private void seedClaims() {
        seedClaim("CLM-1001", List.of(
                new SeedDoc("policy_schedule_1001.txt", DocumentType.POLICY, """
                        Patient Name: Arjun Mehta
                        Policy Number: POL-2022-10441
                        Policy Age Months: 48
                        Network Status: IN_NETWORK
                        """),
                new SeedDoc("discharge_summary_1001.txt", DocumentType.DISCHARGE_SUMMARY, """
                        Patient Name: Arjun Mehta
                        Policy Number: POL-2022-10441
                        Hospital Name: Apex Heart & Vascular Center
                        Network Status: IN_NETWORK
                        Diagnosis: Unstable Angina - Single Vessel CAD
                        Procedure Code: PROC-CARD-01
                        Admission Date: 2026-10-12
                        Discharge Date: 2026-10-15
                        Clinical Course: Successful elective PTCA with drug-eluting stent. Patient remained hemodynamically stable and was discharged on day 3.
                        """),
                new SeedDoc("final_bill_1001.txt", DocumentType.FINAL_BILL, """
                        Patient Name: Arjun Mehta
                        Hospital Name: Apex Heart & Vascular Center
                        Bill Period: 2026-10-12 to 2026-10-15
                        Room Rate Per Day: 4500.00
                        LINE_ITEM | ROOM-301 | Standard Private Room (3 days) | ROOM | 3 | 4500.00 | 13500.00 | 2026-10-12
                        LINE_ITEM | CATH-101 | Coronary Angioplasty & Stent Package | PROCEDURE | 1 | 145000.00 | 145000.00 | 2026-10-13
                        LINE_ITEM | LAB-204 | Post-PTCA Troponin & ECG Panel | DIAGNOSTIC | 1 | 6500.00 | 6500.00 | 2026-10-14
                        Total Claimed: 165000.00
                        """)
        ), 0.96);

        seedClaim("CLM-1002", List.of(
                new SeedDoc("discharge_summary_1002.txt", DocumentType.DISCHARGE_SUMMARY, """
                        Patient Name: Meera Sharma
                        Policy Number: POL-2024-55210
                        Hospital Name: Metro General Hospital
                        Network Status: IN_NETWORK
                        Diagnosis: Acute Appendicitis (Uncomplicated)
                        Procedure Code: PROC-APP-04
                        Admission Date: 2026-10-18
                        Discharge Date: 2026-10-20
                        Policy Age Months: 26
                        Total Claimed: 58000.00
                        Clinical Course: Laparoscopic appendectomy performed without complications. Discharged in stable condition.
                        """)
        ), null);

        seedClaim("CLM-1003", List.of(
                new SeedDoc("discharge_summary_1003.txt", DocumentType.DISCHARGE_SUMMARY, """
                        Patient Name: Rohan Kapoor
                        Policy Number: POL-2023-33918
                        Hospital Name: CityCare Multispecialty Hospital
                        Network Status: IN_NETWORK
                        Diagnosis: Symptomatic Cholelithiasis
                        Procedure Code: PROC-GEN-03
                        Admission Date: 2026-10-14
                        Discharge Date: 2026-10-17
                        Policy Age Months: 36
                        Clinical Course: Laparoscopic cholecystectomy completed; routine 3-day inpatient recovery.
                        """),
                new SeedDoc("final_bill_1003.txt", DocumentType.FINAL_BILL, """
                        Bill Period: 2026-10-14 to 2026-10-17
                        Room Rate Per Day: 7500.00
                        LINE_ITEM | ROOM-DLX | Deluxe Suite Room (3 days) | ROOM | 3 | 7500.00 | 22500.00 | 2026-10-14
                        LINE_ITEM | SURG-CHOLE | Laparoscopic Cholecystectomy | PROCEDURE | 1 | 62000.00 | 62000.00 | 2026-10-15
                        LINE_ITEM | RAD-CT01 | Contrast CT Abdomen | DIAGNOSTIC | 1 | 6500.00 | 6500.00 | 2026-10-14
                        LINE_ITEM | RAD-CT01 | Contrast CT Abdomen | DIAGNOSTIC | 1 | 6500.00 | 6500.00 | 2026-10-14
                        LINE_ITEM | CONS-KIT | Admission Kit & Personal Toiletries | CONSUMABLE | 1 | 1850.00 | 1850.00 | 2026-10-14
                        Total Claimed: 99350.00
                        """)
        ), null);

        seedClaim("CLM-1004", List.of(
                new SeedDoc("policy_1004.txt", DocumentType.POLICY, """
                        Patient Name: Sunita Verma
                        Policy Number: POL-2026-99104
                        Policy Age Months: 10
                        Network Status: IN_NETWORK
                        """),
                new SeedDoc("discharge_summary_1004.txt", DocumentType.DISCHARGE_SUMMARY, """
                        Patient Name: Sunita Verma
                        Policy Number: POL-2026-99104
                        Hospital Name: OrthoPlus Surgical Center
                        Network Status: IN_NETWORK
                        Diagnosis: Severe Osteoarthritis Left Knee (Elective Total Knee Replacement)
                        Procedure Code: PROC-ORTHO-02
                        Admission Date: 2026-10-19
                        Discharge Date: 2026-10-23
                        Clinical Notes: Pre-existing knee pain documented for 3 years prior to admission.
                        """),
                new SeedDoc("final_bill_1004.txt", DocumentType.FINAL_BILL, """
                        Bill Period: 2026-10-19 to 2026-10-23
                        Room Rate Per Day: 4800.00
                        LINE_ITEM | ROOM-PVT | Private Room (4 days) | ROOM | 4 | 4800.00 | 19200.00 | 2026-10-19
                        LINE_ITEM | ORTH-TKR | Total Knee Replacement & Implant | PROCEDURE | 1 | 185000.00 | 185000.00 | 2026-10-20
                        Total Claimed: 204200.00
                        """)
        ), null);

        seedClaim("CLM-1005", List.of(
                new SeedDoc("discharge_summary_1005.txt", DocumentType.DISCHARGE_SUMMARY, """
                        Patient Name: Vikram Rao
                        Policy Number: POL-2023-77412
                        Hospital Name: St. Jude Medical Center
                        Network Status: IN_NETWORK
                        Diagnosis: Chronic Calculous Cholecystitis
                        Procedure Code: PROC-GEN-03
                        Admission Date: 2026-10-01
                        Discharge Date: 2026-10-08
                        Policy Age Months: 38
                        Clinical Course: Routine laparoscopic cholecystectomy performed on day 2. No intra-operative issues noted. Observed on general ward until day 7 for patient convenience.
                        """),
                new SeedDoc("final_bill_1005.txt", DocumentType.FINAL_BILL, """
                        Bill Period: 2026-10-01 to 2026-10-08
                        Room Rate Per Day: 4600.00
                        LINE_ITEM | ROOM-PVT | Standard Private Room (7 days) | ROOM | 7 | 4600.00 | 32200.00 | 2026-10-01
                        LINE_ITEM | SURG-CHOLE | Laparoscopic Cholecystectomy | PROCEDURE | 1 | 58000.00 | 58000.00 | 2026-10-02
                        Total Claimed: 90200.00
                        """)
        ), null);
    }

    private void seedClaim(String claimNumber, List<SeedDoc> docs, Double overrideConfidence) {
        Claim claim = new Claim();
        claim.setClaimNumber(claimNumber);
        claim.setStatus(ClaimStatus.SUBMITTED);
        claim.setCurrentOwner(ClaimOwner.AI_COPILOT);
        claim.setClaimedAmount(BigDecimal.ZERO);
        claim.setCurrency("INR");
        claim = claimRepository.save(claim);

        for (SeedDoc sd : docs) {
            byte[] bytes = sd.content().getBytes(StandardCharsets.UTF_8);
            DocumentExtractionResult res = aiClient.extractDocument(sd.fileName(), "text/plain", sd.docType(), sd.content(), bytes);
            ClaimDocument doc = new ClaimDocument();
            doc.setClaimId(claim.getId());
            doc.setDocType(sd.docType());
            doc.setFileName(sd.fileName());
            doc.setContentType("text/plain");
            doc.setExtractedText(res.extractedText());
            doc.setStructuredJson(res.structuredJson());
            doc.setExtractionConfidence(overrideConfidence != null ? overrideConfidence : res.confidence());
            documentRepository.save(doc);
        }

        workflowService.recordAudit(claim.getId(), AuditActor.HOSPITAL_USER, "CLAIM_PACKET_UPLOADED",
                ClaimStatus.SUBMITTED, ClaimStatus.SUBMITTED,
                "Seeded synthetic claim packet with " + docs.size() + " document(s).");

        claimApplicationService.evaluateClaim(claim.getId());
    }

    private record SeedDoc(String fileName, DocumentType docType, String content) {
    }
}
