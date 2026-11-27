package com.mediapprove.dto;

import com.mediapprove.domain.NetworkStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class ExtractedPacketData {
    private String patientName;
    private String policyNumber;
    private String hospitalName;
    private NetworkStatus networkStatus = NetworkStatus.IN_NETWORK;
    private String diagnosis;
    private String procedureCode;
    private LocalDate admissionDate;
    private LocalDate dischargeDate;
    private LocalDate billStartDate;
    private LocalDate billEndDate;
    private Integer policyAgeMonths;
    private boolean preExistingMentioned;
    private boolean complicationJustification;
    private Integer roomDays;
    private BigDecimal roomRatePerDay;
    private BigDecimal claimedAmount = BigDecimal.ZERO;
    private List<BillLineItemDto> lineItems = new ArrayList<>();
    private List<ExtractedFieldDto> fields = new ArrayList<>();
    private double overallConfidence = 0.85;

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

    public LocalDate getBillStartDate() {
        return billStartDate;
    }

    public void setBillStartDate(LocalDate billStartDate) {
        this.billStartDate = billStartDate;
    }

    public LocalDate getBillEndDate() {
        return billEndDate;
    }

    public void setBillEndDate(LocalDate billEndDate) {
        this.billEndDate = billEndDate;
    }

    public Integer getPolicyAgeMonths() {
        return policyAgeMonths;
    }

    public void setPolicyAgeMonths(Integer policyAgeMonths) {
        this.policyAgeMonths = policyAgeMonths;
    }

    public boolean isPreExistingMentioned() {
        return preExistingMentioned;
    }

    public void setPreExistingMentioned(boolean preExistingMentioned) {
        this.preExistingMentioned = preExistingMentioned;
    }

    public boolean isComplicationJustification() {
        return complicationJustification;
    }

    public void setComplicationJustification(boolean complicationJustification) {
        this.complicationJustification = complicationJustification;
    }

    public Integer getRoomDays() {
        return roomDays;
    }

    public void setRoomDays(Integer roomDays) {
        this.roomDays = roomDays;
    }

    public BigDecimal getRoomRatePerDay() {
        return roomRatePerDay;
    }

    public void setRoomRatePerDay(BigDecimal roomRatePerDay) {
        this.roomRatePerDay = roomRatePerDay;
    }

    public BigDecimal getClaimedAmount() {
        return claimedAmount;
    }

    public void setClaimedAmount(BigDecimal claimedAmount) {
        this.claimedAmount = claimedAmount;
    }

    public List<BillLineItemDto> getLineItems() {
        return lineItems;
    }

    public void setLineItems(List<BillLineItemDto> lineItems) {
        this.lineItems = lineItems;
    }

    public List<ExtractedFieldDto> getFields() {
        return fields;
    }

    public void setFields(List<ExtractedFieldDto> fields) {
        this.fields = fields;
    }

    public double getOverallConfidence() {
        return overallConfidence;
    }

    public void setOverallConfidence(double overallConfidence) {
        this.overallConfidence = overallConfidence;
    }
}
