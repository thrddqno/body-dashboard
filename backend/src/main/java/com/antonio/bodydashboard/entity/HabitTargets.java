package com.antonio.bodydashboard.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.MapKeyEnumerated;
import jakarta.persistence.Table;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

/** Everything to aim for from {@code startsOn} until the next set starts. A missing target is none. */
@Entity
@Table(name = "habit_targets")
public class HabitTargets {

    @Id
    @Column(name = "starts_on")
    private LocalDate startsOn;

    @Column(name = "daily_steps")
    private Integer dailySteps;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "habit_sleep_targets", joinColumns = @JoinColumn(name = "starts_on"))
    @MapKeyColumn(name = "day_of_week", length = 9)
    @MapKeyEnumerated(EnumType.STRING)
    private Map<DayOfWeek, SleepTarget> sleep = new HashMap<>();

    protected HabitTargets() {}

    public HabitTargets(LocalDate startsOn) {
        this.startsOn = startsOn;
    }

    public LocalDate getStartsOn() {
        return startsOn;
    }

    public Integer getDailySteps() {
        return dailySteps;
    }

    public void setDailySteps(Integer dailySteps) {
        this.dailySteps = dailySteps;
    }

    public Map<DayOfWeek, SleepTarget> getSleep() {
        return sleep;
    }
}
