package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.MissedReasonRequest;
import com.antonio.bodydashboard.dto.MissedReasonResponse;
import com.antonio.bodydashboard.service.MissedReasonService;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/missed-reasons/{date}")
public class MissedReasonController {

    private final MissedReasonService missedReasonService;

    public MissedReasonController(MissedReasonService missedReasonService) {
        this.missedReasonService = missedReasonService;
    }

    @PutMapping
    public MissedReasonResponse save(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestBody MissedReasonRequest request) {
        return missedReasonService.save(date, request.reason());
    }
}
