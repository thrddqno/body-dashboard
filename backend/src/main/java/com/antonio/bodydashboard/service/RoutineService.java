package com.antonio.bodydashboard.service;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.PlanExercise;
import com.antonio.bodydashboard.dto.RoutineRequest;
import com.antonio.bodydashboard.dto.RoutineResponse;
import com.antonio.bodydashboard.dto.ScheduleChangeResponse;
import com.antonio.bodydashboard.entity.Routine;
import com.antonio.bodydashboard.entity.ScheduleChange;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.RoutineRepository;
import com.antonio.bodydashboard.repository.ScheduleChangeRepository;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/** Routines and the weekdays they are done on. */
@Service
public class RoutineService {
    static final String REST = "rest";

    private final RoutineRepository routineRepository;
    private final ScheduleChangeRepository scheduleRepository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public RoutineService(
            RoutineRepository routineRepository,
            ScheduleChangeRepository scheduleRepository,
            ObjectMapper objectMapper,
            Clock clock) {
        this.routineRepository = routineRepository;
        this.scheduleRepository = scheduleRepository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    /** Every routine by name, deleted ones included, because past days may still point to them. */
    @Transactional(readOnly = true)
    public List<RoutineResponse> getAll() {
        return routineRepository.findAll().stream()
                .sorted(Comparator.comparing(routine -> nameKey(routine.getName())))
                .map(this::toResponse)
                .toList();
    }

    /** Creates the routine when the ID is new, so sending it twice cannot create two. */
    @Transactional
    public RoutineResponse save(UUID id, RoutineRequest request) {
        Routine routine = routineRepository.findLockedById(id).orElseGet(() -> new Routine(id));
        replaceDetails(routine, request, clock.instant(), LocalDate.now(clock));
        return toResponse(routine);
    }

    /** @param today when deleting, its weekdays become rest from this day */
    void replaceDetails(Routine routine, RoutineRequest request, Instant editedAt, LocalDate today) {
        String name = request.name().strip();
        if (!request.archived()) {
            requireFreeName(routine.getId(), name);
        }
        PlanContent old = routine.getContentJson() == null ? PlanContent.EMPTY : content(routine);
        PlanContent content = new PlanContent(
                "workout",
                name.equals(routine.getName()) ? old.title() : name,
                old.subtitle(),
                old.warmup(),
                request.exercises(),
                old.guardrails(),
                old.optional());
        routine.setName(name);
        routine.setContentJson(objectMapper.writeValueAsString(content));
        routine.setArchived(request.archived());
        routine.setEditedAt(editedAt);
        routineRepository.saveAndFlush(routine);
        if (request.archived()) {
            List<ScheduleChange> changes = scheduleRepository.findAllLocked();
            for (DayOfWeek day : DayOfWeek.values()) {
                if (routine.getId()
                        .equals(latest(changes, day)
                                .map(ScheduleChange::getRoutineId)
                                .orElse(null))) {
                    setDay(changes, day, null, editedAt, today);
                }
            }
        }
    }

    private void requireFreeName(UUID id, String name) {
        String key = nameKey(name);
        if (key.isEmpty() || key.equals(REST)) {
            throw new InvalidRequestException("Choose another name for this routine");
        }
        routineRepository.findAll().stream()
                .filter(other -> !other.isArchived()
                        && !other.getId().equals(id)
                        && nameKey(other.getName()).equals(key))
                .findFirst()
                .ifPresent(other -> {
                    throw new InvalidRequestException("You already have a routine with this name");
                });
    }

    @Transactional(readOnly = true)
    public List<ScheduleChangeResponse> getScheduleChanges() {
        return scheduleRepository.findAllByOrderByStartsOnAsc().stream()
                .map(change ->
                        new ScheduleChangeResponse(change.getDayOfWeek(), change.getStartsOn(), change.getRoutineId()))
                .toList();
    }

    /** The week as last planned, also where that starts later. The phone shows the same. */
    @Transactional(readOnly = true)
    public Map<DayOfWeek, UUID> getSchedule() {
        List<ScheduleChange> changes = scheduleRepository.findAllByOrderByStartsOnAsc();
        Map<DayOfWeek, UUID> days = new EnumMap<>(DayOfWeek.class);
        for (DayOfWeek day : DayOfWeek.values()) {
            days.put(day, latest(changes, day).map(ScheduleChange::getRoutineId).orElse(null));
        }
        return days;
    }

    @Transactional
    public Map<DayOfWeek, UUID> saveSchedule(Map<DayOfWeek, UUID> days) {
        List<ScheduleChange> changes = scheduleRepository.findAllLocked();
        days.forEach((day, routine) -> setDay(changes, day, routine, clock.instant(), LocalDate.now(clock)));
        return getSchedule();
    }

    /** Starts today, so the days of this week that have passed keep what was planned for them. */
    void setDay(List<ScheduleChange> changes, DayOfWeek day, UUID routineId, Instant editedAt, LocalDate today) {
        Optional<ScheduleChange> latest = latest(changes, day);
        if (latest.isPresent() && Objects.equals(latest.get().getRoutineId(), routineId)) {
            return;
        }
        if (routineId != null
                && routineRepository
                        .findById(routineId)
                        .filter(routine -> !routine.isArchived())
                        .isEmpty()) {
            throw new InvalidRequestException(
                    "The routine for " + day.getDisplayName(TextStyle.FULL, Locale.ENGLISH) + " no longer exists");
        }
        // Changes that start later are replaced too, or they would undo this one.
        List<ScheduleChange> replaced = new ArrayList<>(changes.stream()
                .filter(change ->
                        change.getDayOfWeek() == day && !change.getStartsOn().isBefore(today))
                .toList());
        if (replaced.stream().noneMatch(change -> change.getStartsOn().equals(today))) {
            replaced.add(new ScheduleChange(day, today));
        }
        for (ScheduleChange change : replaced) {
            change.setRoutineId(routineId);
            change.setEditedAt(editedAt);
        }
        scheduleRepository.saveAllAndFlush(replaced);
    }

    static Optional<ScheduleChange> latest(List<ScheduleChange> changes, DayOfWeek day) {
        return changes.stream()
                .filter(change -> change.getDayOfWeek() == day)
                .max(Comparator.comparing(ScheduleChange::getStartsOn));
    }

    /** The last change for the weekday that started on or before the date. */
    static Optional<ScheduleChangeResponse> current(
            List<ScheduleChangeResponse> changes, DayOfWeek day, LocalDate date) {
        return changes.stream()
                .filter(change ->
                        change.dayOfWeek() == day && !change.startsOn().isAfter(date))
                .max(Comparator.comparing(ScheduleChangeResponse::startsOn));
    }

    /** UPPER_A, "Upper A" and "upper-a" are the same routine. */
    public static String nameKey(String name) {
        return name.toLowerCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
    }

    RoutineRequest toRequest(Routine routine) {
        return new RoutineRequest(routine.getName(), nullSafe(content(routine).exercises()), routine.isArchived());
    }

    private RoutineResponse toResponse(Routine routine) {
        PlanContent content = content(routine);
        return new RoutineResponse(
                routine.getId(),
                routine.getName(),
                content.title(),
                content.subtitle(),
                nullSafe(content.warmup()),
                nullSafe(content.exercises()),
                nullSafe(content.guardrails()),
                nullSafe(content.optional()),
                routine.isArchived());
    }

    private PlanContent content(Routine routine) {
        try {
            return objectMapper.readValue(routine.getContentJson(), PlanContent.class);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Stored routine is invalid", exception);
        }
    }

    private record PlanContent(
            String type,
            String title,
            String subtitle,
            List<String> warmup,
            List<PlanExercise> exercises,
            List<String> guardrails,
            List<String> optional) {
        static final PlanContent EMPTY =
                new PlanContent("workout", null, null, List.of(), List.of(), List.of(), List.of());
    }
}
