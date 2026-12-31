-- Additive only, so the previous backend still runs against this schema after a rollback. Old logs stay empty.

-- Local times. A log's date is the date of wake_time, so sleep_start is often the evening before.
ALTER TABLE daily_logs ADD COLUMN sleep_start TIMESTAMP;
ALTER TABLE daily_logs ADD COLUMN wake_time TIMESTAMP;
ALTER TABLE daily_logs ADD CONSTRAINT chk_daily_logs_sleep_times CHECK (
    sleep_start IS NULL OR wake_time IS NULL
    OR (wake_time > sleep_start AND wake_time < sleep_start + INTERVAL '24' HOUR)
);

-- What Mi Fitness last filled in, as for imported_sleep_minutes.
ALTER TABLE daily_logs ADD COLUMN imported_sleep_start TIMESTAMP;
ALTER TABLE daily_logs ADD COLUMN imported_wake_time TIMESTAMP;
