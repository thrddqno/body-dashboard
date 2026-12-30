package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.service.DashboardService;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/days")
public class DayController {

    private final DashboardService dashboardService;

    public DayController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping
    public List<DashboardResponse.Day> getDays(
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return dashboardService.getDaysInRange(from, to);
    }
}
