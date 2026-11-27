package com.mediapprove.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "guideline_entries")
public class GuidelineEntry {

    @Id
    private String procedureCode;

    @Column(nullable = false)
    private String procedureName;

    @Column(nullable = false)
    private Integer expectedLosDays;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal maxPackageAmount;

    @Column(columnDefinition = "TEXT")
    private String clinicalCriteria;

    public GuidelineEntry() {
    }

    public GuidelineEntry(String procedureCode, String procedureName, Integer expectedLosDays,
                          BigDecimal maxPackageAmount, String clinicalCriteria) {
        this.procedureCode = procedureCode;
        this.procedureName = procedureName;
        this.expectedLosDays = expectedLosDays;
        this.maxPackageAmount = maxPackageAmount;
        this.clinicalCriteria = clinicalCriteria;
    }

    public String getProcedureCode() {
        return procedureCode;
    }

    public void setProcedureCode(String procedureCode) {
        this.procedureCode = procedureCode;
    }

    public String getProcedureName() {
        return procedureName;
    }

    public void setProcedureName(String procedureName) {
        this.procedureName = procedureName;
    }

    public Integer getExpectedLosDays() {
        return expectedLosDays;
    }

    public void setExpectedLosDays(Integer expectedLosDays) {
        this.expectedLosDays = expectedLosDays;
    }

    public BigDecimal getMaxPackageAmount() {
        return maxPackageAmount;
    }

    public void setMaxPackageAmount(BigDecimal maxPackageAmount) {
        this.maxPackageAmount = maxPackageAmount;
    }

    public String getClinicalCriteria() {
        return clinicalCriteria;
    }

    public void setClinicalCriteria(String clinicalCriteria) {
        this.clinicalCriteria = clinicalCriteria;
    }
}
