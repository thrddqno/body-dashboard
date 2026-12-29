-- Additive only, so the previous backend still runs against this schema after a rollback.

-- What Mi Fitness last filled in. A field that still equals it was not typed by a person or assistant.
ALTER TABLE daily_logs ADD COLUMN imported_steps INTEGER;
ALTER TABLE daily_logs ADD COLUMN imported_sleep_minutes INTEGER;
