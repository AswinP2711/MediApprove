package com.mediapprove.repository;

import com.mediapprove.domain.AuditLogEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditLogEntryRepository extends JpaRepository<AuditLogEntry, Long> {
    List<AuditLogEntry> findByClaimIdOrderByTimestampAsc(Long claimId);
}
