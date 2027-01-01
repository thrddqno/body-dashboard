-- Additive only, so the previous backend still runs against this schema after a rollback.

-- What to aim for from a date on. The latest row on or before a day applies, so older days keep their own targets.
CREATE TABLE habit_targets (
    starts_on DATE PRIMARY KEY,
    daily_steps INTEGER,
    CONSTRAINT chk_habit_targets_daily_steps CHECK (daily_steps > 0)
);

-- One row per weekday with a target, by the day of waking up. A bedtime not before wake_time is the evening before.
CREATE TABLE habit_sleep_targets (
    starts_on DATE NOT NULL REFERENCES habit_targets (starts_on),
    day_of_week VARCHAR(9) NOT NULL,
    bedtime TIME NOT NULL,
    wake_time TIME NOT NULL,
    PRIMARY KEY (starts_on, day_of_week),
    CONSTRAINT chk_habit_sleep_targets_times CHECK (bedtime <> wake_time)
);

ALTER TABLE daily_logs ADD COLUMN late_reason VARCHAR(20);
ALTER TABLE daily_logs ADD CONSTRAINT chk_daily_logs_late_reason CHECK (
    late_reason IN ('CODING', 'PHONE', 'GAMING', 'WORK', 'SOCIAL', 'CANT_SLEEP', 'OTHER')
);
