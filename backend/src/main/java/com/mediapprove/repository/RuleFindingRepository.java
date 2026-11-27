package com.mediapprove.repository;

import com.mediapprove.domain.RuleFinding;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RuleFindingRepository extends JpaRepository<RuleFinding, Long> {
    List<RuleFinding> findByClaimIdOrderByIdAsc(Long claimId);
    void deleteByClaimId(Long claimId);
}
