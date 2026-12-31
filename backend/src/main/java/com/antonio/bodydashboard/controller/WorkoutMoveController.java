package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.WorkoutMoveRequest;
import com.antonio.bodydashboard.dto.WorkoutMoveResponse;
import com.antonio.bodydashboard.service.WorkoutMoveService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workout-moves/{from}")
public class WorkoutMoveController {

    private final WorkoutMoveService workoutMoveService;

    public WorkoutMoveController(WorkoutMoveService workoutMoveService) {
        this.workoutMoveService = workoutMoveService;
    }

    @PutMapping
    public WorkoutMoveResponse move(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @Valid @RequestBody WorkoutMoveRequest request) {
        return workoutMoveService.move(from, request.to());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void undo(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from) {
        workoutMoveService.undo(from);
    }
}
