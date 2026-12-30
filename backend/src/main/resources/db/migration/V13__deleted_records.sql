-- Additive only, so the previous backend still runs against this schema after a rollback.

-- Every deleted workout and weigh-in, so an old copy on the phone cannot bring it back.
CREATE TABLE deleted_records (
    id BIGSERIAL PRIMARY KEY,
    -- WORKOUT or BODY_METRIC
    kind VARCHAR(20) NOT NULL,
    record_id BIGINT NOT NULL,
    -- ID the phone gave a workout it created
    client_id UUID,
    record_date DATE NOT NULL,
    contents_json TEXT NOT NULL,
    -- When it was deleted, which is earlier than created_at when the phone was offline.
    deleted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
