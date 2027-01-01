package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.ActivityRequest;
import com.antonio.bodydashboard.dto.ActivityResponse;
import com.antonio.bodydashboard.service.ActivityService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Each day's activities are read with the day itself. */
@RestController
@RequestMapping("/api/activities/{id}")
public class ActivityController {

    private final ActivityService activityService;

    public ActivityController(ActivityService activityService) {
        this.activityService = activityService;
    }

    @PutMapping
    public ActivityResponse save(@PathVariable UUID id, @Valid @RequestBody ActivityRequest request) {
        return activityService.save(id, request);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        activityService.delete(id);
    }
}
