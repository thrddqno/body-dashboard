package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.HabitTargetsRequest;
import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.dto.HabitsResponse;
import com.antonio.bodydashboard.service.HabitTargetsService;
import com.antonio.bodydashboard.service.analytics.HabitService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/habits")
public class HabitController {

    private final HabitService habitService;
    private final HabitTargetsService habitTargetsService;

    public HabitController(HabitService habitService, HabitTargetsService habitTargetsService) {
        this.habitService = habitService;
        this.habitTargetsService = habitTargetsService;
    }

    /** Habits in the 7 days up to the date, or up to today without one. */
    @GetMapping
    public HabitsResponse find(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return date == null ? habitService.today() : habitService.find(date);
    }

    @GetMapping("/targets")
    public List<HabitTargetsResponse> targets() {
        return habitTargetsService.getAll();
    }

    @PutMapping("/targets/{startsOn}")
    public HabitTargetsResponse saveTargets(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startsOn,
            @Valid @RequestBody HabitTargetsRequest request) {
        return habitTargetsService.save(startsOn, request);
    }
}
