-- Additive only, so the previous backend still runs against this schema after a rollback.

-- What got in the way of a missed workout, as reported. By date, because many missed days have no workout record.
CREATE TABLE missed_reasons (
    date DATE PRIMARY KEY,
    -- Null once cleared. The row stays, so an older offline choice cannot bring it back.
    reason VARCHAR(20),
    edited_at TIMESTAMP WITH TIME ZONE NOT NULL,
    -- When it was stored here, which for an offline choice is later than when it was made.
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT chk_missed_reasons_reason
        CHECK (reason IN ('SLEPT_LATE', 'LOW_ENERGY', 'NO_TIME', 'SICK_OR_SORE', 'OTHER'))
);
