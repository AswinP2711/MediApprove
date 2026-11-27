package com.mediapprove.dto;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;

public record DecisionRequest(
        @NotBlank String decision,
        String notes,
        BigDecimal approvedAmountOverride
) {
}
