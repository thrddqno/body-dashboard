package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.LastExerciseResponse;
import com.antonio.bodydashboard.dto.WorkoutChanges;
import com.antonio.bodydashboard.dto.WorkoutPageResponse;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.dto.WorkoutResponse;
import com.antonio.bodydashboard.dto.WorkoutStatusUpdateRequest;
import com.antonio.bodydashboard.service.WorkoutService;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/workouts")
public class WorkoutController {

    private final WorkoutService workoutService;

    public WorkoutController(WorkoutService workoutService) {
        this.workoutService = workoutService;
    }

    @PostMapping
    public ResponseEntity<WorkoutResponse> create(@Valid @RequestBody WorkoutRequest request) {
        WorkoutResponse response = workoutService.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(response.id())
                .toUri();
        return ResponseEntity.created(location).body(response);
    }

    @GetMapping
    public List<WorkoutResponse> listWorkouts(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from == null && to == null) {
            return workoutService.getAll();
        }
        return workoutService.getByDateRange(from, to);
    }

    @GetMapping("/page")
    public WorkoutPageResponse listWorkoutPage(
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "7") int size) {
        return workoutService.getPage(page, size);
    }

    @GetMapping("/last-exercise")
    public ResponseEntity<LastExerciseResponse> findLastExercise(
            @RequestParam String name,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate before,
            @RequestParam(required = false) Long excludeId) {
        return ResponseEntity.of(workoutService.findLastExercise(name, before, excludeId));
    }

    @GetMapping("/{id}")
    public WorkoutResponse findWorkout(@PathVariable Long id) {
        return workoutService.getById(id);
    }

    @PatchMapping("/{id}/status")
    public WorkoutResponse changeWorkoutStatus(
            @PathVariable Long id, @Valid @RequestBody WorkoutStatusUpdateRequest request) {
        return workoutService.updateStatus(id, request.status());
    }

    @PutMapping("/{id}")
    public WorkoutResponse updateWorkout(@PathVariable Long id, @Valid @RequestBody WorkoutRequest request) {
        return workoutService.updateWorkout(id, request);
    }

    @PatchMapping("/{id}/correction")
    public WorkoutResponse correctWorkout(@PathVariable Long id, @Valid @RequestBody WorkoutChanges changes) {
        return workoutService.correct(id, changes);
    }

    /** @param seen the version on screen when it was deleted. A newer one is not deleted. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteWorkout(@PathVariable Long id, @RequestBody WorkoutRequest seen) {
        workoutService.delete(id, seen);
    }
}
