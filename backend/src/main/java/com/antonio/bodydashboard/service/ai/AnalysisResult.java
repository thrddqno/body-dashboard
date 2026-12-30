package com.antonio.bodydashboard.service.ai;

import java.time.Instant;
import java.util.List;

public record AnalysisResult(
        boolean available,
        String summary,
        List<String> interpretation,
        List<String> strengths,
        List<String> concerns,
        List<String> recommendations,
        Instant generatedAt) {

    /** People follow two or three pieces of advice better than more; docs/ANALYTICS_AND_AI.md has the study. */
    private static final int MAX_RECOMMENDATIONS = 3;

    private static final int MAX_REASONS = 2;

    public AnalysisResult {
        summary = summary == null ? "" : summary;
        interpretation = first(MAX_REASONS, interpretation);
        strengths = first(1, strengths);
        concerns = first(1, concerns);
        recommendations = first(MAX_RECOMMENDATIONS, recommendations);
        generatedAt = generatedAt == null ? Instant.now() : generatedAt;
    }

    private static List<String> first(int limit, List<String> items) {
        return items == null ? List.of() : items.stream().limit(limit).toList();
    }

    public static AnalysisResult unavailable(String reason) {
        return new AnalysisResult(
                false,
                "AI coaching analysis is not configured.",
                List.of(),
                List.of(),
                List.of(reason),
                List.of(reason),
                Instant.now());
    }
}
