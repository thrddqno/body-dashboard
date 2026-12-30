package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.BodyMetricChanges;
import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.service.BodyMetricService;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/body-metrics")
public class BodyMetricController {

    private final BodyMetricService bodyMetricService;

    public BodyMetricController(BodyMetricService bodyMetricService) {
        this.bodyMetricService = bodyMetricService;
    }

    @PostMapping
    public ResponseEntity<BodyMetricResponse> create(@Valid @RequestBody BodyMetricRequest request) {
        BodyMetricResponse response = bodyMetricService.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(response.id())
                .toUri();
        return ResponseEntity.created(location).body(response);
    }

    @GetMapping
    public List<BodyMetricResponse> listBodyMetrics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (from == null && to == null) {
            return bodyMetricService.getAll();
        }
        return bodyMetricService.getBetween(from, to);
    }

    @GetMapping("/{id}")
    public BodyMetricResponse findBodyMetric(@PathVariable Long id) {
        return bodyMetricService.getById(id);
    }

    @PatchMapping("/{id}")
    public BodyMetricResponse correct(@PathVariable Long id, @Valid @RequestBody BodyMetricChanges changes) {
        return bodyMetricService.correct(id, changes);
    }

    /** @param seen the version on screen when it was deleted. A newer one is not deleted. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, @RequestBody BodyMetricRequest seen) {
        bodyMetricService.delete(id, seen);
    }
}
