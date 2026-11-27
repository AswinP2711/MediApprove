package com.mediapprove.dto;

import com.mediapprove.domain.NetworkStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public record UpdateExtractedFieldsRequest(
        String patientName,
        String policyNumber,
        String hospitalName,
        NetworkStatus networkStatus,
        String diagnosis,
        String procedureCode,
        LocalDate admissionDate,
        LocalDate dischargeDate,
        BigDecimal claimedAmount,
        BigDecimal roomRatePerDay,
        Integer policyAgeMonths,
        Boolean preExistingMentioned,
        Boolean complicationJustification
) {
}
