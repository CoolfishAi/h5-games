-- Production PostgreSQL 16+ schema blueprint for @h5-games/api
-- Matches @h5-games/contract domain entities and state-machine invariants.

CREATE TABLE IF NOT EXISTS activities (
    activity_id       VARCHAR(128) PRIMARY KEY,
    title             VARCHAR(80)  NOT NULL,
    subtitle          VARCHAR(160),
    engine_id         VARCHAR(128) NOT NULL,
    status            VARCHAR(16)  NOT NULL
                      CHECK (status IN ('draft', 'active', 'paused', 'ended')),
    starts_at         TIMESTAMPTZ  NOT NULL,
    ends_at           TIMESTAMPTZ  NOT NULL,
    skin_config       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    rules_config      JSONB        NOT NULL,
    share_config      JSONB        NOT NULL,
    prizes_config     JSONB        NOT NULL,
    engine_params     JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_activities_status_window
    ON activities (status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS play_sessions (
    session_id         VARCHAR(128) PRIMARY KEY,
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    participant_id     VARCHAR(128) NOT NULL,
    display_name       VARCHAR(64)  NOT NULL,
    host_env           VARCHAR(32)  NOT NULL
                       CHECK (host_env IN ('wechat', 'wecom', 'douyin', 'company_app', 'browser')),
    play_token_hash    CHAR(64)     NOT NULL,
    state              VARCHAR(16)  NOT NULL
                       CHECK (state IN ('active', 'finished', 'drawn')),
    issued_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    expires_at         TIMESTAMPTZ  NOT NULL,
    accepted_score     INTEGER      CHECK (accepted_score IS NULL OR accepted_score >= 0),
    duration_ms        INTEGER      CHECK (duration_ms IS NULL OR duration_ms >= 0),
    eligible_for_draw  BOOLEAN,
    finished_at        TIMESTAMPTZ,
    draw_id            VARCHAR(128),
    idempotency_key    VARCHAR(128),
    drawn_at           TIMESTAMPTZ,
    CHECK (
        (state = 'active'   AND finished_at IS NULL AND drawn_at IS NULL)
        OR (state = 'finished' AND accepted_score IS NOT NULL AND duration_ms IS NOT NULL AND eligible_for_draw IS NOT NULL AND finished_at IS NOT NULL AND drawn_at IS NULL)
        OR (state = 'drawn'    AND draw_id IS NOT NULL AND idempotency_key IS NOT NULL AND drawn_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_play_sessions_activity_participant
    ON play_sessions (activity_id, participant_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS chance_ledger (
    ledger_id          BIGSERIAL    PRIMARY KEY,
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    participant_id     VARCHAR(128) NOT NULL,
    biz_date           DATE         NOT NULL,
    delta              INTEGER      NOT NULL CHECK (delta <> 0),
    reason             VARCHAR(32)  NOT NULL
                       CHECK (reason IN ('session_consume', 'share_bonus', 'admin_grant', 'refund')),
    ref_session_id     VARCHAR(128) REFERENCES play_sessions(session_id),
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chance_ledger_daily_lookup
    ON chance_ledger (activity_id, participant_id, biz_date);

CREATE TABLE IF NOT EXISTS prize_inventory (
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    prize_id           VARCHAR(128) NOT NULL,
    kind               VARCHAR(16)  NOT NULL
                       CHECK (kind IN ('redeem_code', 'lead_capture')),
    weight             DOUBLE PRECISION NOT NULL CHECK (weight >= 0),
    total_stock        INTEGER      NOT NULL CHECK (total_stock >= 0),
    remaining_stock    INTEGER      NOT NULL CHECK (remaining_stock >= 0 AND remaining_stock <= total_stock),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (activity_id, prize_id)
);

CREATE TABLE IF NOT EXISTS prize_records (
    record_id          VARCHAR(128) PRIMARY KEY,
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    participant_id     VARCHAR(128) NOT NULL,
    prize_id           VARCHAR(128) NOT NULL,
    prize_name         VARCHAR(64)  NOT NULL,
    prize_image_url    VARCHAR(2048) NOT NULL,
    kind               VARCHAR(16)  NOT NULL
                       CHECK (kind IN ('redeem_code', 'lead_capture')),
    status             VARCHAR(24)  NOT NULL
                       CHECK (status IN ('issued', 'pending_lead', 'lead_submitted', 'redeemed')),
    redeem_code        VARCHAR(64),
    instructions       VARCHAR(500),
    expires_at         TIMESTAMPTZ,
    required_fields    JSONB,
    lead_info          JSONB,
    submitted_at       TIMESTAMPTZ,
    redeemed_at        TIMESTAMPTZ,
    operator_id        VARCHAR(64),
    won_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CHECK (
        (status = 'issued' AND kind = 'redeem_code' AND redeem_code IS NOT NULL AND expires_at IS NOT NULL)
        OR (status = 'pending_lead' AND kind = 'lead_capture' AND required_fields IS NOT NULL)
        OR (status = 'lead_submitted' AND kind = 'lead_capture' AND required_fields IS NOT NULL AND lead_info IS NOT NULL AND submitted_at IS NOT NULL)
        OR (status = 'redeemed' AND redeemed_at IS NOT NULL AND operator_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_prize_records_redeem_code
    ON prize_records (redeem_code)
    WHERE redeem_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_prize_records_participant
    ON prize_records (activity_id, participant_id, won_at DESC);

CREATE TABLE IF NOT EXISTS leaderboard_scores (
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    participant_id     VARCHAR(128) NOT NULL,
    display_name       VARCHAR(64)  NOT NULL,
    best_score         INTEGER      NOT NULL CHECK (best_score >= 0),
    achieved_at        TIMESTAMPTZ  NOT NULL,
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (activity_id, participant_id)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_ranking
    ON leaderboard_scores (activity_id, best_score DESC, achieved_at ASC, participant_id ASC);

CREATE TABLE IF NOT EXISTS draw_idempotency (
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id),
    participant_id     VARCHAR(128) NOT NULL,
    idempotency_key    VARCHAR(128) NOT NULL,
    session_id         VARCHAR(128) NOT NULL REFERENCES play_sessions(session_id),
    draw_id            VARCHAR(128) NOT NULL,
    response_payload   JSONB        NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (activity_id, participant_id, idempotency_key),
    UNIQUE (session_id)
);

CREATE TABLE IF NOT EXISTS activity_events (
    event_id           BIGSERIAL    PRIMARY KEY,
    activity_id        VARCHAR(128) NOT NULL REFERENCES activities(activity_id) ON DELETE CASCADE,
    participant_id     VARCHAR(128) NOT NULL,
    event_type         VARCHAR(24)  NOT NULL
                       CHECK (event_type IN ('init')),
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_events_activity
    ON activity_events (activity_id, event_type);
