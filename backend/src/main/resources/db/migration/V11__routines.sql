-- Additive only: training_plans stays as it was, so the previous backend still runs after a rollback.

CREATE TABLE routines (
    id UUID PRIMARY KEY,
    -- Saved as the workout type of a session. UPPER_A and "Upper A" are the same name.
    name VARCHAR(100) NOT NULL,
    content_json TEXT NOT NULL,
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    edited_at TIMESTAMP WITH TIME ZONE
);

-- What each weekday holds from a date on. The latest row on or before a date applies; no routine means rest.
CREATE TABLE schedule_changes (
    id BIGSERIAL PRIMARY KEY,
    day_of_week VARCHAR(9) NOT NULL,
    starts_on DATE NOT NULL,
    routine_id UUID REFERENCES routines (id),
    edited_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_schedule_changes_day UNIQUE (day_of_week, starts_on)
);

INSERT INTO routines (id, name, content_json)
SELECT CAST(CASE workout_type
        WHEN 'UPPER_A' THEN '00000000-0000-4000-8000-000000000001'
        WHEN 'LOWER_A' THEN '00000000-0000-4000-8000-000000000002'
        WHEN 'UPPER_B' THEN '00000000-0000-4000-8000-000000000003'
        WHEN 'LOWER_B' THEN '00000000-0000-4000-8000-000000000004'
        WHEN 'FULLBODY' THEN '00000000-0000-4000-8000-000000000005' END AS UUID),
    workout_type, content_json
FROM training_plans
WHERE id IN (SELECT MIN(id) FROM training_plans WHERE workout_type <> 'REST' GROUP BY workout_type);

INSERT INTO schedule_changes (day_of_week, starts_on, routine_id)
SELECT plan.day_of_week, DATE '1970-01-01', routine.id
FROM training_plans plan
LEFT JOIN routines routine ON routine.name = plan.workout_type
WHERE plan.day_of_week IS NOT NULL;
