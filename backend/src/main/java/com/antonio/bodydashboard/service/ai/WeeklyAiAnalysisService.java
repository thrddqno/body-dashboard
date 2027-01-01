package com.antonio.bodydashboard.service.ai;

import com.antonio.bodydashboard.dto.DataGap;
import com.antonio.bodydashboard.dto.WeeklyAiAnalysisResponse;
import com.antonio.bodydashboard.entity.WeeklyAiAnalysis;
import com.antonio.bodydashboard.repository.ActivityRepository;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WeeklyAiAnalysisRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.DeletedRecords;
import com.antonio.bodydashboard.service.analytics.Units;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

@Service
public class WeeklyAiAnalysisService {
    private static final DateTimeFormatter DISPLAY_DATE =
            DateTimeFormatter.ofPattern("EEEE, MMM d, uuuu", Locale.ENGLISH);
    private static final DateTimeFormatter SHORT_DATE = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH);

    private final AnalysisContextBuilder analysisContextBuilder;
    private final AiProvider aiProvider;
    private final WeeklyAiAnalysisRepository repository;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final BodyMetricRepository bodyMetricRepository;
    private final DailyLogRepository dailyLogRepository;
    private final WorkoutRepository workoutRepository;
    private final MissedReasonRepository missedReasonRepository;
    private final ActivityRepository activityRepository;
    private final DeletedRecords deletedRecords;

    public WeeklyAiAnalysisService(
            AnalysisContextBuilder analysisContextBuilder,
            AiProvider aiProvider,
            WeeklyAiAnalysisRepository repository,
            ObjectMapper objectMapper,
            Clock clock,
            BodyMetricRepository bodyMetricRepository,
            DailyLogRepository dailyLogRepository,
            WorkoutRepository workoutRepository,
            MissedReasonRepository missedReasonRepository,
            ActivityRepository activityRepository,
            DeletedRecords deletedRecords) {
        this.analysisContextBuilder = analysisContextBuilder;
        this.aiProvider = aiProvider;
        this.repository = repository;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.bodyMetricRepository = bodyMetricRepository;
        this.dailyLogRepository = dailyLogRepository;
        this.workoutRepository = workoutRepository;
        this.missedReasonRepository = missedReasonRepository;
        this.activityRepository = activityRepository;
        this.deletedRecords = deletedRecords;
    }

    public WeeklyAiAnalysisResponse analyzeCurrentWeek() {
        AnalysisContext context = analysisContextBuilder.buildCurrentDashboardContext();
        WeeklyAiAnalysisResponse response;
        if (hasInsufficientData(context)) {
            response = WeeklyAiAnalysisResponse.insufficientData(knownFactStrings(context), context.dataGaps());
        } else {
            response = toWeeklyResponse(aiProvider.analyze(context), context);
        }

        persist(context, response);
        return response;
    }

    @Transactional(readOnly = true)
    public Optional<WeeklyAiAnalysisResponse> latest() {
        return repository.findFirstByOrderByGeneratedAtDescIdDesc().map(entity -> deserialize(entity)
                .withFreshness(freshness(entity)));
    }

    private WeeklyAiAnalysisResponse.Freshness freshness(WeeklyAiAnalysis entity) {
        boolean previousWeek = entity.getPeriodEnd()
                .isBefore(WeekRange.containing(LocalDate.now(clock)).start());
        // Record timestamps are JVM-local LocalDateTime values (entity @PrePersist/@PreUpdate).
        LocalDateTime generated = LocalDateTime.ofInstant(entity.getGeneratedAt(), ZoneId.systemDefault());
        boolean updated = bodyMetricRepository.existsByCreatedAtAfter(generated)
                || dailyLogRepository.existsByCreatedAtAfterOrUpdatedAtAfter(generated, generated)
                || workoutRepository.existsByCreatedAtAfterOrUpdatedAtAfter(generated, generated)
                || missedReasonRepository.existsByUpdatedAtAfter(entity.getGeneratedAt())
                || activityRepository.existsByUpdatedAtAfter(entity.getGeneratedAt())
                || deletedRecords.anySince(entity.getGeneratedAt());
        return new WeeklyAiAnalysisResponse.Freshness(previousWeek, updated);
    }

    private void persist(AnalysisContext context, WeeklyAiAnalysisResponse response) {
        try {
            WeeklyAiAnalysis entity = new WeeklyAiAnalysis();
            entity.setPeriodStart(context.currentWeek().start());
            entity.setPeriodEnd(context.currentWeek().end());
            entity.setResponseJson(objectMapper.writeValueAsString(response));
            entity.setGeneratedAt(response.generatedAt());
            repository.save(entity);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Unable to persist weekly AI analysis", exception);
        }
    }

    private WeeklyAiAnalysisResponse deserialize(WeeklyAiAnalysis entity) {
        try {
            JsonNode stored = objectMapper.readTree(entity.getResponseJson());
            return normalizeLegacyFacts(
                    objectMapper.treeToValue(withCodedDataGaps(stored), WeeklyAiAnalysisResponse.class));
        } catch (JacksonException exception) {
            throw new IllegalStateException("Stored weekly AI analysis is invalid", exception);
        }
    }

    /** Analyses stored before gap codes existed hold plain strings; convert them to coded gaps. */
    private JsonNode withCodedDataGaps(JsonNode stored) {
        JsonNode gaps = stored.path("dataGaps");
        if (!(stored instanceof ObjectNode object) || !gaps.isArray()) {
            return stored;
        }
        ArrayNode coded = objectMapper.createArrayNode();
        for (JsonNode gap : gaps) {
            coded.add(gap.isString() ? objectMapper.valueToTree(DataGap.fromLegacyMessage(gap.asString())) : gap);
        }
        object.set("dataGaps", coded);
        return object;
    }

    private WeeklyAiAnalysisResponse normalizeLegacyFacts(WeeklyAiAnalysisResponse response) {
        List<String> knownFacts =
                response.knownFacts().stream().map(this::normalizeLegacyFact).toList();
        return new WeeklyAiAnalysisResponse(
                response.summary(),
                knownFacts,
                response.interpretation(),
                response.strengths(),
                response.concerns(),
                response.recommendations(),
                response.dataGaps(),
                response.generatedAt());
    }

    private String normalizeLegacyFact(String fact) {
        try {
            String periodPrefix = "Analysis period: ";
            if (fact.startsWith(periodPrefix)) {
                String[] dates = fact.substring(periodPrefix.length()).split(" to ", 2);
                if (dates.length == 2) {
                    return periodPrefix + DISPLAY_DATE.format(LocalDate.parse(dates[0])) + " to "
                            + DISPLAY_DATE.format(LocalDate.parse(dates[1]));
                }
            }

            String sleepPrefix = "Average sleep: ";
            String minutesSuffix = " minutes";
            if (fact.startsWith(sleepPrefix) && fact.endsWith(minutesSuffix)) {
                String minutes = fact.substring(sleepPrefix.length(), fact.length() - minutesSuffix.length());
                BigDecimal hours = Units.minutesToHours(new BigDecimal(minutes));
                return sleepPrefix + hours + " hours";
            }
        } catch (RuntimeException ignored) {
            // Preserve older stored text if it does not match the application-owned legacy format.
        }
        return fact;
    }

    private WeeklyAiAnalysisResponse toWeeklyResponse(AnalysisResult result, AnalysisContext context) {
        return new WeeklyAiAnalysisResponse(
                result.summary(),
                knownFactStrings(context),
                result.interpretation(),
                result.strengths(),
                result.concerns(),
                result.recommendations(),
                context.dataGaps(),
                result.generatedAt());
    }

    private boolean hasInsufficientData(AnalysisContext context) {
        return context.body().latestWeightKg() == null
                && context.recovery().averageSleepHours() == null
                && context.recovery().averageSteps() == null
                && context.recentDailyLogs().isEmpty()
                && context.recentWorkouts().isEmpty()
                && context.recentActivities().isEmpty();
    }

    private List<String> knownFactStrings(AnalysisContext context) {
        List<String> facts = new ArrayList<>();
        facts.add(
                "Analysis period: " + DISPLAY_DATE.format(context.currentWeek().start()) + " to "
                        + DISPLAY_DATE.format(context.currentWeek().end()));
        addIfPresent(facts, "Latest weight", context.body().latestWeightKg(), "kg");
        addIfPresent(facts, "Seven-day weight change", context.body().sevenDayWeightChangeKg(), "kg");
        addIfPresent(facts, "Thirty-day weight change", context.body().thirtyDayWeightChangeKg(), "kg");
        // The answer is saved, so the averages have to say which days they are of.
        AnalysisContext.RecoveryFacts recovery = context.recovery();
        String days =
                ", " + SHORT_DATE.format(recovery.periodStart()) + " to " + SHORT_DATE.format(recovery.periodEnd());
        addIfPresent(facts, "Average sleep", recovery.averageSleepHours(), "hours" + days);
        addIfPresent(facts, "Average steps", recovery.averageSteps(), "steps" + days);
        AnalysisContext.TrainingFacts training = context.training();
        facts.add("Scheduled workouts done: " + training.completedWorkoutsThisWeek());
        facts.add("Missed workouts: " + training.missedWorkoutsThisWeek()
                + (training.madeUpWorkoutsThisWeek() > 0
                        ? ", " + training.madeUpWorkoutsThisWeek() + " made up later"
                        : ""));
        if (training.extraWorkoutsThisWeek() > 0) {
            facts.add("Extra workouts: " + training.extraWorkoutsThisWeek());
        }
        addIfPresent(facts, "Adherence", context.training().adherencePercentage(), "%");
        return facts;
    }

    private void addIfPresent(List<String> facts, String label, Object value, String unit) {
        if (value != null) {
            facts.add(label + ": " + value + " " + unit);
        }
    }
}
