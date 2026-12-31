-- Additive only, so the previous backend still runs against this schema after a rollback.

-- A missed gym day done on a rest day later the same week. The schedule and the logged workouts stay as they are.
CREATE TABLE workout_moves (
    from_date DATE PRIMARY KEY,
    -- Null once undone. The row stays, so a move made offline before the undo cannot bring it back.
    to_date DATE,
    workout_type VARCHAR(100) NOT NULL,
    edited_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_workout_moves_to_date UNIQUE (to_date),
    CONSTRAINT chk_workout_moves_later CHECK (to_date > from_date)
);
