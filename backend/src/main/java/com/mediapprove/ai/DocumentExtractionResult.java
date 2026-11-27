package com.mediapprove.ai;

import com.mediapprove.dto.ExtractedPacketData;

public record DocumentExtractionResult(
        ExtractedPacketData data,
        String extractedText,
        String structuredJson,
        double confidence,
        String extractionMode
) {
}
