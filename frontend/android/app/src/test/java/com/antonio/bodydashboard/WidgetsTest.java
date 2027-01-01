package com.antonio.bodydashboard;

import static org.junit.Assert.assertEquals;

import java.time.LocalDate;
import org.junit.Test;

public class WidgetsTest {

    private final LocalDate today = LocalDate.of(2026, 1, 7);

    @Test
    public void anOpenWorkoutFollowsTheDay() {
        assertEquals("PLANNED", Widgets.statusOn("PLANNED", today.plusDays(1), today));
        assertEquals("TODAY", Widgets.statusOn("PLANNED", today, today));
        assertEquals("MISSED", Widgets.statusOn("TODAY", today.minusDays(1), today));
        assertEquals("MISSED", Widgets.statusOn("PLANNED", today.minusDays(1), today));
    }

    @Test
    public void otherDaysKeepTheirStatus() {
        for (String status : new String[] { "DONE", "MISSED", "MOVED", "REST", "NO_PLAN" })
            assertEquals(status, Widgets.statusOn(status, today.minusDays(1), today));
    }

    @Test
    public void namesWorkoutTypesLikeTheApp() {
        assertEquals("Upper A", Widgets.typeName("UPPER_A"));
        assertEquals("Full body", Widgets.typeName("FULLBODY"));
        assertEquals("Upper + core", Widgets.typeName("Upper + core"));
    }
}
