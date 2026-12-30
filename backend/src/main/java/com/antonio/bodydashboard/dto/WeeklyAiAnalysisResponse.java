package com.antonio.bodydashboard.dto;

import java.time.Instant;
import java.util.List;

public record WeeklyAiAnalysisResponse(
        String summary,
        List<String> knownFacts,
        List<String> interpretation,
        List<String> strengths,
        List<String> concerns,
        List<String> recommendations,
        List<DataGap> dataGaps,
        Instant generatedAt,
        Freshness freshness) {

    /**
     * Whether the analysis still describes current data; recomputed whenever a stored analysis is read.
     *
     * @param previousWeek the analysed week ended before the current week started
     * @param updatedSinceGenerated a body metric, daily log, or workout was created, changed or deleted afterwards
     */
    public record Freshness(boolean previousWeek, boolean updatedSinceGenerated) {
        public static final Freshness CURRENT = new Freshness(false, false);
    }

    public WeeklyAiAnalysisResponse(
            String summary,
            List<String> knownFacts,
            List<String> interpretation,
            List<String> strengths,
            List<String> concerns,
            List<String> recommendations,
            List<DataGap> dataGaps,
            Instant generatedAt) {
        this(
                summary,
                knownFacts,
                interpretation,
                strengths,
                concerns,
                recommendations,
                dataGaps,
                generatedAt,
                Freshness.CURRENT);
    }

    public WeeklyAiAnalysisResponse withFreshness(Freshness value) {
        return new WeeklyAiAnalysisResponse(
                summary,
                knownFacts,
                interpretation,
                strengths,
                concerns,
                recommendations,
                dataGaps,
                generatedAt,
                value);
    }

    public WeeklyAiAnalysisResponse {
        summary = summary == null ? "" : summary;
        knownFacts = knownFacts == null ? List.of() : List.copyOf(knownFacts);
        interpretation = interpretation == null ? List.of() : List.copyOf(interpretation);
        strengths = strengths == null ? List.of() : List.copyOf(strengths);
        concerns = concerns == null ? List.of() : List.copyOf(concerns);
        recommendations = recommendations == null ? List.of() : List.copyOf(recommendations);
        dataGaps = dataGaps == null ? List.of() : List.copyOf(dataGaps);
        generatedAt = generatedAt == null ? Instant.now() : generatedAt;
        freshness = freshness == null ? Freshness.CURRENT : freshness;
    }

    public static WeeklyAiAnalysisResponse insufficientData(List<String> knownFacts, List<DataGap> dataGaps) {
        return new WeeklyAiAnalysisResponse(
                "Log body metrics, recovery data, and workout outcomes this week before changing your training plan. The available evidence is too limited for a more specific coaching recommendation.",
                knownFacts,
                List.of(
                        "No trend or coaching interpretation was generated because the available facts are too limited."),
                List.of(),
                List.of("Not enough body, recovery, or completed/missed workout data exists for this week."),
                List.of(
                        "Log body metrics, daily recovery data, and workout outcomes before requesting weekly AI analysis."),
                dataGaps,
                Instant.now());
    }
}
