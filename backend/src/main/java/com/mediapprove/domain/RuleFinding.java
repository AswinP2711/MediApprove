package com.mediapprove.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "rule_findings", indexes = @Index(name = "idx_finding_claim_id", columnList = "claimId"))
public class RuleFinding {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long claimId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FindingCategory category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FindingSeverity severity;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    private String policyClauseCitation;

    @Column(columnDefinition = "TEXT")
    private String quotedClauseText;

    private Double confidenceScore = 1.0;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getClaimId() {
        return claimId;
    }

    public void setClaimId(Long claimId) {
        this.claimId = claimId;
    }

    public FindingCategory getCategory() {
        return category;
    }

    public void setCategory(FindingCategory category) {
        this.category = category;
    }

    public FindingSeverity getSeverity() {
        return severity;
    }

    public void setSeverity(FindingSeverity severity) {
        this.severity = severity;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getExplanation() {
        return explanation;
    }

    public void setExplanation(String explanation) {
        this.explanation = explanation;
    }

    public String getPolicyClauseCitation() {
        return policyClauseCitation;
    }

    public void setPolicyClauseCitation(String policyClauseCitation) {
        this.policyClauseCitation = policyClauseCitation;
    }

    public String getQuotedClauseText() {
        return quotedClauseText;
    }

    public void setQuotedClauseText(String quotedClauseText) {
        this.quotedClauseText = quotedClauseText;
    }

    public Double getConfidenceScore() {
        return confidenceScore;
    }

    public void setConfidenceScore(Double confidenceScore) {
        this.confidenceScore = confidenceScore;
    }
}
