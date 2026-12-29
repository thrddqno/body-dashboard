-- Additive only, so the previous backend still runs against this schema after a rollback.

-- ID the phone gives a workout it created offline.
ALTER TABLE workouts ADD COLUMN client_id UUID;
ALTER TABLE workouts ADD CONSTRAINT uq_workouts_client_id UNIQUE (client_id);

-- When a person or assistant last changed the record. Automatic jobs leave it alone, unlike updated_at.
-- Null on rows written by an older backend; readers fall back to updated_at or created_at.
ALTER TABLE workouts ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE daily_logs ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE body_metrics ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;

-- Phone changes already handled, so resending one returns its first result instead of applying it again.
CREATE TABLE applied_sync_ops (
    id UUID PRIMARY KEY,
    result_json TEXT,
    replaced_json TEXT,
    applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
