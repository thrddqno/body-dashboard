package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.RoutineRequest;
import com.antonio.bodydashboard.dto.RoutineResponse;
import com.antonio.bodydashboard.service.RoutineService;
import jakarta.validation.Valid;
import java.time.DayOfWeek;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class RoutineController {

    private final RoutineService routineService;

    public RoutineController(RoutineService routineService) {
        this.routineService = routineService;
    }

    @GetMapping("/routines")
    public List<RoutineResponse> getAll() {
        return routineService.getAll();
    }

    @PutMapping("/routines/{id}")
    public RoutineResponse save(@PathVariable UUID id, @Valid @RequestBody RoutineRequest request) {
        return routineService.save(id, request);
    }

    /** The routine for each weekday from today on. Null means rest. */
    @GetMapping("/schedule")
    public Map<DayOfWeek, UUID> getSchedule() {
        return routineService.getSchedule();
    }

    /** A missing weekday stays as it is. */
    @PutMapping("/schedule")
    public Map<DayOfWeek, UUID> saveSchedule(@RequestBody Map<DayOfWeek, UUID> days) {
        return routineService.saveSchedule(days);
    }
}
