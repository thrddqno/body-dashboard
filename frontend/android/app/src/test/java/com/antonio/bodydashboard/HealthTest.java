package com.antonio.bodydashboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.Test;

public class HealthTest {

    private final LocalDate day = LocalDate.of(2026, 1, 3);
    private final Health.Night night = new Health.Night(at(2, 23, 30), at(3, 6, 0));
    private final Health.Night nap = new Health.Night(at(3, 13, 0), at(3, 14, 30));

    private static LocalDateTime at(int day, int hour, int minute) {
        return LocalDateTime.of(2026, 1, day, hour, minute);
    }

    @Test
    public void theLongestSessionCountsForTheDayItEndsOn() {
        assertEquals(night, Health.longest(List.of(nap, night)).get(day));
        assertEquals(night, Health.longest(List.of(night, nap)).get(day));
        Health.Night afterMidnight = new Health.Night(at(4, 0, 45), at(4, 7, 0));
        assertEquals(afterMidnight, Health.longest(List.of(night, afterMidnight)).get(day.plusDays(1)));
    }

    @Test
    public void aDayWithOnlyANapHasNoNight() {
        assertTrue(Health.longest(List.of(nap)).isEmpty());
        assertTrue(Health.longest(List.of(new Health.Night(at(3, 3, 0), at(3, 5, 59)))).isEmpty());
        assertEquals(1, Health.longest(List.of(new Health.Night(at(3, 3, 0), at(3, 6, 0)))).size());
    }

    @Test
    public void timesAreInManilaToTheMinute() {
        assertEquals(night, Health.Night.of(Instant.parse("2026-01-02T15:30:41Z"), Instant.parse("2026-01-02T22:00:05Z")));
    }
}
