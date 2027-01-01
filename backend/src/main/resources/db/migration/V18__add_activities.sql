-- Additive only, so the previous backend still runs against this schema after a rollback.

-- Anything active that is not a gym workout, such as badminton. It never counts as a gym day.
CREATE TABLE activities (
    -- Made where the activity was entered, so sending it twice saves it once.
    id UUID PRIMARY KEY,
    date DATE NOT NULL,
    name VARCHAR(100) NOT NULL,
    minutes INTEGER,
    note TEXT,
    -- The row stays once deleted, so an older offline edit cannot bring it back unnoticed.
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    edited_at TIMESTAMP WITH TIME ZONE NOT NULL,
    -- When it was stored here, which for an offline entry is later than when it was made.
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT chk_activities_minutes CHECK (minutes BETWEEN 1 AND 1440)
);

CREATE INDEX idx_activities_date ON activities (date);
