package com.mediapprove.ai;

public record ClauseMatchResult(
        String clauseNumber,
        String clauseTitle,
        String quotedClauseText,
        String verdict,
        String rationale,
        double confidence
) {
}
