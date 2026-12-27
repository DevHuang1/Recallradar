CREATE TABLE IF NOT EXISTS android_ratings (
    stars SMALLINT PRIMARY KEY CHECK (stars BETWEEN 1 AND 5),
    rating_count BIGINT NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    updated_at_unix BIGINT NOT NULL DEFAULT 0 CHECK (updated_at_unix >= 0)
);
