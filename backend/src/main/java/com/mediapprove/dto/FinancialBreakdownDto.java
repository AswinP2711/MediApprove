package com.mediapprove.dto;

import java.math.BigDecimal;
import java.util.List;

public record FinancialBreakdownDto(
        String currency,
        BigDecimal claimedAmount,
        BigDecimal nonPayableConsumablesDeduction,
        BigDecimal roomRentExcessDeduction,
        BigDecimal duplicateChargeDeduction,
        BigDecimal exclusionOrLimitDeduction,
        BigDecimal outOfNetworkCoPay,
        BigDecimal approvedEstimateAmount,
        BigDecimal patientPayableAmount,
        List<BillLineItemDto> auditedLineItems
) {
    public FinancialBreakdownDto {
        if (currency == null || currency.isBlank()) {
            currency = "INR";
        }
    }

    public FinancialBreakdownDto(
            BigDecimal claimedAmount,
            BigDecimal nonPayableConsumablesDeduction,
            BigDecimal roomRentExcessDeduction,
            BigDecimal duplicateChargeDeduction,
            BigDecimal exclusionOrLimitDeduction,
            BigDecimal outOfNetworkCoPay,
            BigDecimal approvedEstimateAmount,
            BigDecimal patientPayableAmount,
            List<BillLineItemDto> auditedLineItems
    ) {
        this(
                "INR",
                claimedAmount,
                nonPayableConsumablesDeduction,
                roomRentExcessDeduction,
                duplicateChargeDeduction,
                exclusionOrLimitDeduction,
                outOfNetworkCoPay,
                approvedEstimateAmount,
                patientPayableAmount,
                auditedLineItems
        );
    }
}
