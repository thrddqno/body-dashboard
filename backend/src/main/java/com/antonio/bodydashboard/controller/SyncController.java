package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.SyncRequest;
import com.antonio.bodydashboard.dto.SyncResponse;
import com.antonio.bodydashboard.service.SyncService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sync")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping(consumes = "application/json")
    public ResponseEntity<SyncResponse> sync(@Valid @RequestBody SyncRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(syncService.sync(request));
    }
}
