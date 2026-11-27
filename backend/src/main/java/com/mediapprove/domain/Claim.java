package com.mediapprove.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "claims")
public class Claim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String claimNumber;

    private String patientName;
    private String policyNumber;
    private String hospitalName;

    @Enumerated(EnumType.STRING)
    private NetworkStatus networkStatus = NetworkStatus.IN_NETWORK;

    private String diagnosis;
    private String procedureCode;
    private LocalDate admissionDate;
    private LocalDate dischargeDate;

    @Column(precision = 12, scale = 2)
    private BigDecimal claimedAmount = BigDecimal.ZERO;

    @Column(precision = 12, scale = 2)
    private BigDecimal approvedEstimateAmount = BigDecimal.ZERO;

    @Column(precision = 12, scale = 2)
    private BigDecimal patientPayableAmount = BigDecimal.ZERO;

    @Column(length = 8)
    private String currency = "INR";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ClaimStatus status = ClaimStatus.SUBMITTED;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ClaimOwner currentOwner = ClaimOwner.AI_COPILOT;

    @Column(length = 500)
    private String pendingAction;

    @Column(length = 500)
    private String delayReason;

    private Double overallConfidence = 0.0;

    @Column(columnDefinition = "TEXT")
    private String plainLanguageSummary;

    @Column(columnDefinition = "TEXT")
    private String extractedFieldsJson;

    @Column(columnDefinition = "TEXT")
    private String financialBreakdownJson;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getClaimNumber() {
        return claimNumber;
    }

    public void setClaimNumber(String claimNumber) {
        this.claimNumber = claimNumber;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String patientName) {
        this.patientName = patientName;
    }

    public String getPolicyNumber() {
        return policyNumber;
    }

    public void setPolicyNumber(String policyNumber) {
        this.policyNumber = policyNumber;
    }

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
    }

    public NetworkStatus getNetworkStatus() {
        return networkStatus;
    }

    public void setNetworkStatus(NetworkStatus networkStatus) {
        this.networkStatus = networkStatus;
    }

    public String getDiagnosis() {
        return diagnosis;
    }

    public void setDiagnosis(String diagnosis) {
        this.diagnosis = diagnosis;
    }

    public String getProcedureCode() {
        return procedureCode;
    }

    public void setProcedureCode(String procedureCode) {
        this.procedureCode = procedureCode;
    }

    public LocalDate getAdmissionDate() {
        return admissionDate;
    }

    public void setAdmissionDate(LocalDate admissionDate) {
        this.admissionDate = admissionDate;
    }

    public LocalDate getDischargeDate() {
        return dischargeDate;
    }

    public void setDischargeDate(LocalDate dischargeDate) {
        this.dischargeDate = dischargeDate;
    }

    public BigDecimal getClaimedAmount() {
        return claimedAmount;
    }

    public void setClaimedAmount(BigDecimal claimedAmount) {
        this.claimedAmount = claimedAmount;
    }

    public BigDecimal getApprovedEstimateAmount() {
        return approvedEstimateAmount;
    }

    public void setApprovedEstimateAmount(BigDecimal approvedEstimateAmount) {
        this.approvedEstimateAmount = approvedEstimateAmount;
    }

    public BigDecimal getPatientPayableAmount() {
        return patientPayableAmount;
    }

    public void setPatientPayableAmount(BigDecimal patientPayableAmount) {
        this.patientPayableAmount = patientPayableAmount;
    }

    public String getCurrency() {
        return (currency == null || currency.isBlank()) ? "INR" : currency;
    }

    public void setCurrency(String currency) {
        this.currency = (currency == null || currency.isBlank()) ? "INR" : currency;
    }

    public ClaimStatus getStatus() {
        return status;
    }

    public void setStatus(ClaimStatus status) {
        this.status = status;
    }

    public ClaimOwner getCurrentOwner() {
        return currentOwner;
    }

    public void setCurrentOwner(ClaimOwner currentOwner) {
        this.currentOwner = currentOwner;
    }

    public String getPendingAction() {
        return pendingAction;
    }

    public void setPendingAction(String pendingAction) {
        this.pendingAction = pendingAction;
    }

    public String getDelayReason() {
        return delayReason;
    }

    public void setDelayReason(String delayReason) {
        this.delayReason = delayReason;
    }

    public Double getOverallConfidence() {
        return overallConfidence;
    }

    public void setOverallConfidence(Double overallConfidence) {
        this.overallConfidence = overallConfidence;
    }

    public String getPlainLanguageSummary() {
        return plainLanguageSummary;
    }

    public void setPlainLanguageSummary(String plainLanguageSummary) {
        this.plainLanguageSummary = plainLanguageSummary;
    }

    public String getExtractedFieldsJson() {
        return extractedFieldsJson;
    }

    public void setExtractedFieldsJson(String extractedFieldsJson) {
        this.extractedFieldsJson = extractedFieldsJson;
    }

    public String getFinancialBreakdownJson() {
        return financialBreakdownJson;
    }

    public void setFinancialBreakdownJson(String financialBreakdownJson) {
        this.financialBreakdownJson = financialBreakdownJson;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
