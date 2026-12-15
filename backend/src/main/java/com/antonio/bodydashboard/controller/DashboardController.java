package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.service.DashboardService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping
    public DashboardResponse getDashboardSnapshot() {
        return dashboardService.getDashboard();
    }
}
