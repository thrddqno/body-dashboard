package com.antonio.bodydashboard.service.analytics;

import com.antonio.bodydashboard.dto.WorkoutMoveResponse;
import java.time.LocalDate;
import java.util.Map;

/**
 * What each date holds, with the moves that apply already in it: a moved day holds rest, and its new day the workout.
 *
 * @param types the workout type of each date. Dates before any schedule are missing
 * @param moves by the day they moved from
 */
public record WorkoutSchedule(Map<LocalDate, String> types, Map<LocalDate, WorkoutMoveResponse> moves) {

    public LocalDate movedTo(LocalDate date) {
        WorkoutMoveResponse move = moves.get(date);
        return move == null ? null : move.toDate();
    }

    public LocalDate movedFrom(LocalDate date) {
        return moves.values().stream()
                .filter(move -> move.toDate().equals(date))
                .map(WorkoutMoveResponse::fromDate)
                .findFirst()
                .orElse(null);
    }
}
