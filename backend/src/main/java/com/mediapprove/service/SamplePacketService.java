package com.mediapprove.service;

import com.mediapprove.domain.DocumentType;
import com.mediapprove.dto.SamplePacketDto;
import com.mediapprove.dto.SamplePacketDto.SampleFileDto;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.NoSuchElementException;

@Service
public class SamplePacketService {

    // Minimal valid 1x1 PNG pixel in base64 so browsers/file inputs treat it as a real PNG image for Vision OCR testing
    private static final String TINY_PNG_BASE64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

    private static final List<SamplePacketDto> PRESETS = List.of(
            new SamplePacketDto(
                    "clean-cardiac",
                    "Clean Cardiac Cashless Packet",
                    "Complete in-network angioplasty packet within all sub-limits and guidelines (high confidence).",
                    List.of(
                            new SampleFileDto("discharge_summary_clean.txt", DocumentType.DISCHARGE_SUMMARY, "text/plain", """
                                    Patient Name: Priya Deshmukh
                                    Policy Number: POL-2022-44109
                                    Hospital Name: Apex Heart & Vascular Center
                                    Network Status: IN_NETWORK
                                    Diagnosis: Single Vessel Coronary Artery Disease
                                    Procedure Code: PROC-CARD-01
                                    Admission Date: 2026-11-01
                                    Discharge Date: 2026-11-04
                                    Policy Age Months: 42
                                    Clinical Course: Uncomplicated PTCA with stent; discharged stable on day 3.
                                    """, false),
                            new SampleFileDto("final_bill_clean.txt", DocumentType.FINAL_BILL, "text/plain", """
                                    Bill Period: 2026-11-01 to 2026-11-04
                                    Room Rate Per Day: 4500.00
                                    LINE_ITEM | ROOM-PVT | Standard Private Room (3 days) | ROOM | 3 | 4500.00 | 13500.00 | 2026-11-01
                                    LINE_ITEM | CATH-PTCA | Coronary Angioplasty Package | PROCEDURE | 1 | 142000.00 | 142000.00 | 2026-11-02
                                    Total Claimed: 155500.00
                                    """, false)
                    )
            ),
            new SamplePacketDto(
                    "billing-anomaly",
                    "Billing Anomaly & Out-of-Network Packet",
                    "Contains duplicate ultrasound charge, room rent above ₹5,000/day, non-payable consumables, and date mismatch.",
                    List.of(
                            new SampleFileDto("discharge_summary_anomaly.txt", DocumentType.DISCHARGE_SUMMARY, "text/plain", """
                                    Patient Name: Daniel Brooks
                                    Policy Number: POL-2024-70122
                                    Hospital Name: Harborview Specialty Clinic
                                    Network Status: OUT_OF_NETWORK
                                    Diagnosis: Acute Cholecystitis
                                    Procedure Code: PROC-GEN-03
                                    Admission Date: 2026-11-05
                                    Discharge Date: 2026-11-08
                                    Policy Age Months: 30
                                    Clinical Course: Laparoscopic cholecystectomy completed smoothly.
                                    """, false),
                            new SampleFileDto("final_bill_anomaly.txt", DocumentType.FINAL_BILL, "text/plain", """
                                    Bill Period: 2026-11-05 to 2026-11-09
                                    Room Rate Per Day: 7200.00
                                    LINE_ITEM | ROOM-DLX | Deluxe Suite (3 days) | ROOM | 3 | 7200.00 | 21600.00 | 2026-11-05
                                    LINE_ITEM | SURG-GEN | Laparoscopic Cholecystectomy | PROCEDURE | 1 | 62000.00 | 62000.00 | 2026-11-06
                                    LINE_ITEM | RAD-US01 | Abdominal Ultrasound | DIAGNOSTIC | 1 | 3500.00 | 3500.00 | 2026-11-05
                                    LINE_ITEM | RAD-US01 | Abdominal Ultrasound | DIAGNOSTIC | 1 | 3500.00 | 3500.00 | 2026-11-05
                                    LINE_ITEM | CONS-ADM | Admission Kit & Gloves | CONSUMABLE | 1 | 1500.00 | 1500.00 | 2026-11-05
                                    Total Claimed: 92100.00
                                    """, false)
                    )
            ),
            new SamplePacketDto(
                    "missing-bill",
                    "Incomplete Packet (Missing Final Bill)",
                    "Uploads only Discharge Summary to trigger NEEDS_INFO status and Hospital ownership.",
                    List.of(
                            new SampleFileDto("discharge_summary_incomplete.txt", DocumentType.DISCHARGE_SUMMARY, "text/plain", """
                                    Patient Name: Ananya Iyer
                                    Policy Number: POL-2023-61002
                                    Hospital Name: Metro General Hospital
                                    Network Status: IN_NETWORK
                                    Diagnosis: Acute Appendicitis
                                    Procedure Code: PROC-APP-04
                                    Admission Date: 2026-11-10
                                    Discharge Date: 2026-11-12
                                    Policy Age Months: 32
                                    Total Claimed: 55000.00
                                    """, false)
                    )
            ),
            new SamplePacketDto(
                    "scanned-bill-ocr",
                    "Scanned Hospital Bill Image (Vision OCR)",
                    "Uploads a Discharge Summary + scanned PNG bill image to exercise multimodal Vision OCR & low-confidence routing.",
                    List.of(
                            new SampleFileDto("discharge_summary_scan.txt", DocumentType.DISCHARGE_SUMMARY, "text/plain", """
                                    Patient Name: Kavita Nair
                                    Policy Number: POL-2025-88412
                                    Hospital Name: CityCare Heart & Ortho Institute
                                    Network Status: IN_NETWORK
                                    Diagnosis: Acute Appendicitis
                                    Procedure Code: PROC-APP-04
                                    Admission Date: 2026-10-10
                                    Discharge Date: 2026-10-13
                                    Policy Age Months: 30
                                    """, false),
                            new SampleFileDto("scanned_final_bill.png", DocumentType.FINAL_BILL, "image/png", TINY_PNG_BASE64, true)
                    )
            )
    );

    public List<SamplePacketDto> listPresets() {
        return PRESETS;
    }

    public SamplePacketDto getPreset(String preset) {
        return PRESETS.stream()
                .filter(p -> p.preset().equalsIgnoreCase(preset))
                .findFirst()
                .orElseThrow(() -> new NoSuchElementException("Unknown sample preset: " + preset));
    }
}
