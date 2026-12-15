package com.antonio.bodydashboard.mapper;

import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.entity.BodyMetric;

public final class BodyMetricMapper {
    private BodyMetricMapper() {}

    public static BodyMetricResponse toResponse(BodyMetric bodyMetric) {
        return new BodyMetricResponse(
                bodyMetric.getId(),
                bodyMetric.getDate(),
                bodyMetric.getWeightKg(),
                bodyMetric.getWaistCm(),
                bodyMetric.getBodyFatPercentage(),
                bodyMetric.getCreatedAt());
    }
}
