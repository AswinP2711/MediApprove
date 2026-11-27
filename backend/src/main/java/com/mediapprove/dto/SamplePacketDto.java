package com.mediapprove.dto;

import com.mediapprove.domain.DocumentType;

import java.util.List;

public record SamplePacketDto(
        String preset,
        String title,
        String description,
        List<SampleFileDto> files
) {
    public record SampleFileDto(
            String fileName,
            DocumentType docType,
            String contentType,
            String content,
            boolean base64Encoded
    ) {
    }
}
