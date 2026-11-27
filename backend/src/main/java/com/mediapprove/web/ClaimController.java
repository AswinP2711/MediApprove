package com.mediapprove.web;

import com.mediapprove.domain.GuidelineEntry;
import com.mediapprove.dto.*;
import com.mediapprove.policy.PolicyClause;
import com.mediapprove.policy.SeededPolicyCatalog;
import com.mediapprove.repository.GuidelineEntryRepository;
import com.mediapprove.service.ClaimApplicationService;
import com.mediapprove.service.SamplePacketService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/claims")
public class ClaimController {

    private final ClaimApplicationService claimService;
    private final SeededPolicyCatalog policyCatalog;
    private final GuidelineEntryRepository guidelineRepository;
    private final SamplePacketService samplePacketService;

    public ClaimController(ClaimApplicationService claimService,
                           SeededPolicyCatalog policyCatalog,
                           GuidelineEntryRepository guidelineRepository,
                           SamplePacketService samplePacketService) {
        this.claimService = claimService;
        this.policyCatalog = policyCatalog;
        this.guidelineRepository = guidelineRepository;
        this.samplePacketService = samplePacketService;
    }

    @GetMapping
    public List<ClaimSummaryDto> listClaims(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String owner,
            @RequestParam(required = false) Boolean reviewQueueOnly,
            @RequestParam(required = false) String search) {
        return claimService.listClaims(status, owner, reviewQueueOnly, search);
    }

    @GetMapping("/{id}")
    public ClaimDetailDto getClaim(@PathVariable Long id) {
        return claimService.getClaimDetail(id);
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClaimDetailDto uploadPacket(
            @RequestParam(value = "claimId", required = false) Long claimId,
            @RequestPart("files") List<MultipartFile> files,
            @RequestParam(value = "docTypes", required = false) List<String> docTypes) throws Exception {
        return claimService.uploadAndProcess(claimId, files, docTypes);
    }

    @PostMapping(value = "/{claimId}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClaimDetailDto addOrReplaceDocuments(
            @PathVariable Long claimId,
            @RequestPart("files") List<MultipartFile> files,
            @RequestParam(value = "docTypes", required = false) List<String> docTypes,
            @RequestParam(value = "replaceDocId", required = false) Long replaceDocId) throws Exception {
        return claimService.addOrReplaceDocuments(claimId, files, docTypes, replaceDocId);
    }

    @DeleteMapping("/{claimId}/documents/{docId}")
    public ClaimDetailDto deleteDocument(@PathVariable Long claimId, @PathVariable Long docId) {
        return claimService.deleteDocument(claimId, docId);
    }

    @PatchMapping("/{claimId}/extracted-fields")
    public ClaimDetailDto updateExtractedFields(
            @PathVariable Long claimId,
            @RequestBody UpdateExtractedFieldsRequest request) {
        return claimService.updateExtractedFields(claimId, request);
    }

    @PostMapping("/{id}/evaluate")
    public ClaimDetailDto evaluateClaim(@PathVariable Long id) {
        return claimService.evaluateClaim(id);
    }

    @PostMapping("/{id}/decision")
    public ClaimDetailDto decideClaim(@PathVariable Long id,
                                      @Valid @RequestBody DecisionRequest request) {
        return claimService.decideClaim(id, request);
    }

    @GetMapping("/policy-clauses")
    public List<PolicyClause> getPolicyClauses() {
        return policyCatalog.getAllClauses();
    }

    @GetMapping("/guidelines")
    public List<GuidelineEntry> getGuidelines() {
        return guidelineRepository.findAll();
    }

    @GetMapping("/sample-packets")
    public List<SamplePacketDto> listSamplePackets() {
        return samplePacketService.listPresets();
    }

    @GetMapping("/sample-packets/{preset}")
    public SamplePacketDto getSamplePacket(@PathVariable String preset) {
        return samplePacketService.getPreset(preset);
    }
}
