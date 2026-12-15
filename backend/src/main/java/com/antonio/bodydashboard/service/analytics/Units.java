package com.antonio.bodydashboard.service.analytics;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class Units {

    private static final BigDecimal MINUTES_PER_HOUR = BigDecimal.valueOf(60);

    private Units() {}

    /** Converts minutes to hours rounded to one decimal place (HALF_UP). */
    public static BigDecimal minutesToHours(BigDecimal minutes) {
        return minutes.divide(MINUTES_PER_HOUR, 1, RoundingMode.HALF_UP);
    }

    public static BigDecimal minutesToHours(int minutes) {
        return minutesToHours(BigDecimal.valueOf(minutes));
    }
}
