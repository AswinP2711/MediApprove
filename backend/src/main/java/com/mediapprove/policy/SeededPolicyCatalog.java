package com.mediapprove.policy;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Component
public class SeededPolicyCatalog {

    public static final BigDecimal SUM_INSURED_LIMIT = new BigDecimal("500000.00");
    public static final BigDecimal DAILY_ROOM_RENT_CAP = new BigDecimal("5000.00");
    public static final BigDecimal DAILY_ICU_CAP = new BigDecimal("12000.00");

    private static final List<PolicyClause> CLAUSES = List.of(
            new PolicyClause(
                    "Clause 1.2",
                    "Policy Active & Sum Insured",
                    "ELIGIBILITY",
                    "Coverage applies to active policies in good standing up to an annual Sum Insured of ₹5,00,000 per insured member, subject to policy terms, sub-limits, and co-payments."
            ),
            new PolicyClause(
                    "Clause 2.1",
                    "Waiting Period",
                    "EXCLUSION",
                    "An initial 30-day waiting period applies to all non-accidental illnesses from policy inception. Specific scheduled procedures including cataract surgery, joint replacement, hernia repair, and cholecystectomy carry a 24-month waiting period unless continuous prior renewal is documented."
            ),
            new PolicyClause(
                    "Clause 3.4",
                    "Room Rent Sub-limit",
                    "SUB_LIMIT",
                    "Standard private hospital room accommodation is covered up to ₹5,000.00 per day. Charges billed in excess of ₹5,000.00 per day are ineligible and borne by the patient."
            ),
            new PolicyClause(
                    "Clause 3.5",
                    "ICU Charges Cap",
                    "SUB_LIMIT",
                    "Intensive Care Unit (ICU) bed, nursing, and continuous monitoring charges are covered up to ₹12,000.00 per day when clinically indicated."
            ),
            new PolicyClause(
                    "Clause 4.2",
                    "Pre-existing Disease Exclusion",
                    "EXCLUSION",
                    "Any pre-existing condition diagnosed, treated, or exhibiting symptoms within 48 months prior to policy inception is excluded during the first 36 months of continuous policy coverage."
            ),
            new PolicyClause(
                    "Clause 5.1",
                    "Non-Payable Consumables",
                    "BILLING",
                    "Non-medical, administrative, and disposable personal hygiene items including admission kits, gloves, thermometers, toiletries, bio-medical waste fees, and guest meals are non-payable and deducted to patient responsibility."
            ),
            new PolicyClause(
                    "Clause 5.4",
                    "Out-of-Network Co-Pay",
                    "COPAY",
                    "In-network cashless admissions carry 0% co-payment on admissible charges. Admissions at out-of-network hospitals are subject to a mandatory 20% patient co-payment on admissible charges."
            ),
            new PolicyClause(
                    "Clause 6.3",
                    "Network Hospital Cashless Eligibility",
                    "NETWORK",
                    "Direct cashless settlement with the hospital is authorized only for empaneled in-network providers upon verification of active policy status and complete discharge documentation."
            ),
            new PolicyClause(
                    "Clause 7.1",
                    "Mandatory Cashless Documentation",
                    "DOCUMENTATION",
                    "Adjudication of a cashless hospitalization claim requires a signed Discharge Summary and an Itemized Final Hospital Bill. Incomplete packets are placed in NEEDS_INFO status pending hospital submission."
            ),
            new PolicyClause(
                    "Clause 8.2",
                    "Clinical Necessity & Extended Stay",
                    "CLINICAL",
                    "Length of stay exceeding standard clinical guideline expectations requires documented medical justification in the discharge summary, such as post-operative complications, infection, hemodynamic instability, or delayed recovery."
            )
    );

    public List<PolicyClause> getAllClauses() {
        return CLAUSES;
    }

    public Optional<PolicyClause> findByNumber(String clauseNumber) {
        return CLAUSES.stream()
                .filter(c -> c.clauseNumber().equalsIgnoreCase(clauseNumber))
                .findFirst();
    }
}
