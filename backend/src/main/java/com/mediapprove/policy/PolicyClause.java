package com.mediapprove.policy;

public record PolicyClause(
        String clauseNumber,
        String title,
        String category,
        String clauseText
) {
    public String citation() {
        return clauseNumber + " " + title;
    }
}
