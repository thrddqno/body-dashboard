-- Additive only, so the previous backend still runs against this schema after a rollback.

-- Null when it was not timed or entered.
ALTER TABLE workouts ADD COLUMN duration_minutes INTEGER;
ALTER TABLE workouts ADD CONSTRAINT chk_workouts_duration_minutes_range CHECK (duration_minutes BETWEEN 1 AND 1440);
