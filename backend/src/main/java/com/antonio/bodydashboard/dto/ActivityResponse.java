package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.Activity;
import java.time.LocalDate;
import java.util.UUID;

public record ActivityResponse(UUID id, LocalDate date, String name, Integer minutes, String note) {

    public static ActivityResponse of(Activity activity) {
        return new ActivityResponse(
                activity.getId(), activity.getDate(), activity.getName(), activity.getMinutes(), activity.getNote());
    }
}
