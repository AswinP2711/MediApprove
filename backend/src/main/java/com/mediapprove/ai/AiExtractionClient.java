package com.mediapprove.ai;

import com.mediapprove.domain.Claim;
import com.mediapprove.domain.DocumentType;
import com.mediapprove.domain.RuleFinding;
import com.mediapprove.dto.ExtractedPacketData;
import com.mediapprove.dto.FinancialBreakdownDto;
import com.mediapprove.policy.PolicyClause;

import java.util.List;

public interface AiExtractionClient {

    DocumentExtractionResult extractDocument(
            String fileName,
            String contentType,
            DocumentType docType,
            String extractedText,
            byte[] rawBytes
    );

    List<ClauseMatchResult> mapFactsToPolicyClauses(
            ExtractedPacketData packet,
            List<PolicyClause> clauses
    );

    String generatePlainLanguageSummary(
            Claim claim,
            List<RuleFinding> findings,
            FinancialBreakdownDto breakdown
    );
}
