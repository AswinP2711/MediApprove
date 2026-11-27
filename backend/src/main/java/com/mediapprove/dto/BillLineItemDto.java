package com.mediapprove.dto;

import java.math.BigDecimal;

public record BillLineItemDto(
        String code,
        String description,
        String category,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal amount,
        String serviceDate,
        boolean payable,
        String deductionReason
) {
}
