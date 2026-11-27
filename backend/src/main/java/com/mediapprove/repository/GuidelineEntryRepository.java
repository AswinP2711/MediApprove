package com.mediapprove.repository;

import com.mediapprove.domain.GuidelineEntry;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GuidelineEntryRepository extends JpaRepository<GuidelineEntry, String> {
}
