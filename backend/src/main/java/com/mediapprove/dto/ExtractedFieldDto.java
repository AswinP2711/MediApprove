package com.mediapprove.dto;

public record ExtractedFieldDto(
        String fieldName,
        String value,
        double confidence,
        String sourceSnippet,
        String documentName
) {
}
