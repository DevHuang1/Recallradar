CREATE TABLE IF NOT EXISTS record_reports (
    id TEXT PRIMARY KEY,
    record_id TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('broken_source', 'wrong_match', 'missing_details', 'other')),
    message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1200),
    created_at_unix BIGINT NOT NULL CHECK (created_at_unix >= 0),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'resolved', 'dismissed')),
    reviewed_at_unix BIGINT
);

CREATE INDEX IF NOT EXISTS idx_record_reports_status_created
    ON record_reports (status, created_at_unix DESC);
CREATE INDEX IF NOT EXISTS idx_record_reports_record_id
    ON record_reports (record_id);

CREATE TABLE IF NOT EXISTS outcome_reports (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    context TEXT NOT NULL CHECK (context IN ('RecallCheck', 'ClaimCheck', 'PriceMonitor', 'PilotFeedback')),
    outcome TEXT NOT NULL CHECK (outcome IN ('VerifiedWarning', 'CorrectedMessage', 'PlannerFollowUp', 'ToolFeedback')),
    action TEXT NOT NULL CHECK (action IN ('checked_source', 'stopped_using', 'shared_warning', 'contacted_professional', 'flagged_market', 'investigated_market', 'checked_another_source', 'saved_for_later', 'could_not_act', 'only_checked', 'reported_problem')),
    usefulness TEXT CHECK (usefulness IS NULL OR usefulness IN ('helpful', 'somewhat_helpful', 'not_helpful', 'incorrect')),
    language TEXT NOT NULL,
    mode TEXT NOT NULL,
    country_code TEXT,
    region_code TEXT,
    source_record_id TEXT,
    created_at_unix BIGINT NOT NULL CHECK (created_at_unix >= 0),
    received_at_unix BIGINT NOT NULL CHECK (received_at_unix >= 0),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'accepted', 'duplicate', 'needs_followup', 'rejected')),
    reviewed_at_unix BIGINT
);

CREATE INDEX IF NOT EXISTS idx_outcome_reports_status_received
    ON outcome_reports (status, received_at_unix DESC);
CREATE INDEX IF NOT EXISTS idx_outcome_reports_context
    ON outcome_reports (context);
CREATE INDEX IF NOT EXISTS idx_outcome_reports_language
    ON outcome_reports (language);

CREATE TABLE IF NOT EXISTS audit_events (
    id BIGSERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    actor_type TEXT NOT NULL DEFAULT 'system' CHECK (actor_type IN ('admin', 'system', 'migration')),
    actor_id TEXT,
    request_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created ON audit_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit_events (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_type ON audit_events (event_type);
