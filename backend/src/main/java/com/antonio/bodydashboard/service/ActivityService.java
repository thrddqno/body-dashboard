package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.ActivityRequest;
import com.antonio.bodydashboard.dto.ActivityResponse;
import com.antonio.bodydashboard.entity.Activity;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.ActivityRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Activities outside the gym. They stand beside the schedule and the workouts, and change neither. */
@Service
public class ActivityService {

    private final ActivityRepository repository;
    private final Clock clock;

    public ActivityService(ActivityRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ActivityResponse> getAll() {
        return repository.findByDeletedFalseOrderByDateAscNameAscIdAsc().stream()
                .map(ActivityResponse::of)
                .toList();
    }

    /** Creates it, or replaces the one with this ID. */
    @Transactional
    public ActivityResponse save(UUID id, ActivityRequest request) {
        return ActivityResponse.of(store(find(id), canonical(request), clock.instant()));
    }

    /** Deleting again does no harm. */
    @Transactional
    public void delete(UUID id) {
        repository.findLockedById(id).filter(activity -> !activity.isDeleted()).ifPresent(activity -> {
            ActivityRequest last = toRequest(activity);
            store(
                    activity,
                    new ActivityRequest(last.date(), last.name(), last.minutes(), last.note(), true),
                    clock.instant());
        });
    }

    /** The saved one, locked, or a new one without an edit time. */
    Activity find(UUID id) {
        return repository.findLockedById(id).orElseGet(() -> new Activity(id));
    }

    Activity store(Activity activity, ActivityRequest values, Instant editedAt) {
        if (values.date().isAfter(LocalDate.now(clock))) {
            throw new InvalidRequestException("An activity cannot be in the future");
        }
        activity.change(
                values.date(),
                values.name(),
                values.minutes(),
                values.note(),
                values.deleted(),
                editedAt,
                clock.instant());
        return repository.saveAndFlush(activity);
    }

    static ActivityRequest canonical(ActivityRequest request) {
        return new ActivityRequest(
                request.date(),
                request.name() == null ? null : request.name().strip(),
                request.minutes(),
                FieldMerge.blankToNull(request.note()),
                Boolean.TRUE.equals(request.deleted()));
    }

    static ActivityRequest toRequest(Activity activity) {
        return new ActivityRequest(
                activity.getDate(),
                activity.getName(),
                activity.getMinutes(),
                activity.getNote(),
                activity.isDeleted());
    }
}
