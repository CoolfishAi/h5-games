import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { Redis } from "ioredis";
import { z } from "zod";
import {
  ActivityIdSchema,
  ActivitySnapshotSchema,
  LeadSubmittedPrizeRecordSchema,
  PrizeIdSchema,
  RedeemedPrizeRecordSchema,
  normalizeRedeemCode,
  validateRequiredLeadFields,
  type ActivityAnalyticsFunnelResponse,
  type ActivityId,
  type ActivityInitResponse,
  type ActivityListResponse,
  type ActivitySnapshot,
  type AdminActivityResponse,
  type AdminGetActivityResponse,
  type AnalyticsPrizeBreakdown,
  type CreateSessionResponse,
  type DrawResponse,
  type FinishSessionResponse,
  type IdempotencyKey,
  type LeadInfo,
  type LeaderboardResponse,
  type MyPrizesResponse,
  type ParticipantId,
  type ParticipantProfile,
  type PlayToken,
  type PrizeInventoryItem,
  type PrizeRecordId,
  type RedeemCode,
  type SessionId,
  type SubmitLeadResponse,
  type VerifyRedeemResponse,
} from "@h5-games/contract";
import {
  createSeedLeaderboard,
  loadTemplateActivities,
  type SeedLeaderboardRecord,
} from "../data/seed-activities.js";
import { fail, ok, type StoreResult } from "../domain/errors.js";
import {
  isScoreEligibleForDraw,
  validateScoreSubmission,
} from "../domain/session.js";
import {
  DEFAULT_SESSION_TTL_MS,
  GLOBAL_FUNNEL_TITLE,
  buildAnalyticsFunnelSteps,
  buildGlobalPrizeBreakdown,
  computeRemainingStockAfterUpsert,
  createDefaultIdGenerator,
  isActivityWindowOpen,
  toActivitySummary,
  toIsoDateTime,
  toBusinessDayKey,
  validateActivityForUpsert,
  type GameStore,
  type IdGenerator,
  type PrizeRecordStatsEntry,
  type StoreDriver,
} from "./game-store.js";
import {
  hashPlayToken,
  isPgUniqueViolation,
  mapActivityRow,
  mapInventoryRow,
  mapLeaderboardRow,
  mapPrizeRecordRow,
  mapSessionRow,
} from "./pg-mappers.js";
import { executePostgresRedisDraw } from "./pg-redis-draw.js";

const SCHEMA_SQL_URL = new URL("../../db/schema.sql", import.meta.url);
const DRAW_LUA_URL = new URL("../../db/draw_atomic.lua", import.meta.url);

export const ACTIVITY_UPSERT_SQL = `INSERT INTO activities (
  activity_id, title, subtitle, engine_id, status,
  starts_at, ends_at, skin_config, rules_config,
  share_config, prizes_config, engine_params
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb)
ON CONFLICT (activity_id) DO UPDATE SET
  engine_id = EXCLUDED.engine_id,
  skin_config = EXCLUDED.skin_config,
  title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle,
  rules_config = EXCLUDED.rules_config,
  share_config = EXCLUDED.share_config,
  prizes_config = EXCLUDED.prizes_config,
  engine_params = EXCLUDED.engine_params,
  updated_at = NOW()`;

const ADMIN_ACTIVITY_INSERT_SQL = `INSERT INTO activities (
  activity_id, title, subtitle, engine_id, status,
  starts_at, ends_at, skin_config, rules_config,
  share_config, prizes_config, engine_params
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb)`;

const ADMIN_ACTIVITY_UPDATE_SQL = `UPDATE activities
SET
  title = $2,
  subtitle = $3,
  engine_id = $4,
  status = $5,
  starts_at = $6,
  ends_at = $7,
  skin_config = $8::jsonb,
  rules_config = $9::jsonb,
  share_config = $10::jsonb,
  prizes_config = $11::jsonb,
  engine_params = $12::jsonb,
  updated_at = NOW()
WHERE activity_id = $1`;

const WonByPrizeRowSchema = z.object({
  prize_id: PrizeIdSchema,
  won_count: z.coerce.number().int().nonnegative(),
});

const InitCountRowSchema = z.object({
  init_count: z.coerce.number().int().nonnegative(),
});

const SessionFunnelRowSchema = z.object({
  session_count: z.coerce.number().int().nonnegative(),
  finished_count: z.coerce.number().int().nonnegative(),
  eligible_count: z.coerce.number().int().nonnegative(),
  drawn_count: z.coerce.number().int().nonnegative(),
});

const PrizeFunnelRowSchema = z.object({
  won_count: z.coerce.number().int().nonnegative(),
  lead_submitted_count: z.coerce.number().int().nonnegative(),
  redeemed_count: z.coerce.number().int().nonnegative(),
});

const UniqueParticipantsRowSchema = z.object({
  unique_participants: z.coerce.number().int().nonnegative(),
});

const SinglePrizeRecordStatsRowSchema = z.object({
  prize_id: PrizeIdSchema,
  prize_name: z.string(),
  kind: z.enum(["redeem_code", "lead_capture"]),
  won_count: z.coerce.number().int().nonnegative(),
  redeemed_count: z.coerce.number().int().nonnegative(),
});

const GlobalInventoryRowSchema = z.object({
  activity_id: ActivityIdSchema,
  prize_id: PrizeIdSchema,
  remaining_stock: z.coerce.number().int().nonnegative(),
});

const GlobalPrizeRecordStatsRowSchema = z.object({
  activity_id: ActivityIdSchema,
  prize_id: PrizeIdSchema,
  prize_name: z.string(),
  kind: z.enum(["redeem_code", "lead_capture"]),
  won_count: z.coerce.number().int().nonnegative(),
  redeemed_count: z.coerce.number().int().nonnegative(),
});

const CountRowSchema = z.object({
  used_today: z.coerce.number().int().nonnegative(),
  total_used: z.coerce.number().int().nonnegative(),
});

const UsedTodayRowSchema = z.object({
  used_today: z.coerce.number().int().nonnegative(),
});

const ScoreRowSchema = z.object({
  best_score: z.coerce.number().int().nonnegative(),
});

const RankRowSchema = z.object({
  rank: z.coerce.number().int().positive(),
});

export interface PostgresRedisGameStoreOptions {
  readonly databaseUrl: string;
  readonly redisUrl: string;
  readonly keyPrefix?: string;
  readonly activities?: readonly ActivitySnapshot[];
  readonly seedLeaderboard?: readonly SeedLeaderboardRecord[];
  readonly now?: () => number;
  readonly rng?: () => number;
  readonly idGenerator?: IdGenerator;
  readonly sessionTtlMs?: number;
}

export class PostgresRedisGameStore implements GameStore {
  public readonly driver: StoreDriver = "postgres-redis";
  private readonly pool: Pool;
  private readonly redis: Redis;
  private readonly keyPrefix: string;
  private readonly seedActivities: readonly ActivitySnapshot[];
  private readonly seedLeaderboard: readonly SeedLeaderboardRecord[];
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly idGenerator: IdGenerator;
  private readonly sessionTtlMs: number;
  private luaScript: string | null = null;
  private closed = false;

  constructor(options: PostgresRedisGameStoreOptions) {
    this.pool = new Pool({
      connectionString: options.databaseUrl,
      max: 20,
    });
    this.redis = new Redis(options.redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
    this.keyPrefix = options.keyPrefix ?? "h5g";
    this.seedActivities = (options.activities ?? loadTemplateActivities()).map(
      (activity) => ActivitySnapshotSchema.parse(activity),
    );
    this.seedLeaderboard =
      options.seedLeaderboard ??
      (options.activities === undefined ? createSeedLeaderboard() : []);
    this.now = options.now ?? (() => Date.now());
    this.rng = options.rng ?? (() => Math.random());
    this.idGenerator = options.idGenerator ?? createDefaultIdGenerator();
    this.sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  }

  async initialize(): Promise<void> {
    const [schemaSql, luaScript] = await Promise.all([
      readFile(SCHEMA_SQL_URL, "utf8"),
      readFile(DRAW_LUA_URL, "utf8"),
    ]);
    this.luaScript = luaScript;

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(schemaSql);

      for (const activity of this.seedActivities) {
        await client.query(
          ACTIVITY_UPSERT_SQL,
          [
            activity.activityId,
            activity.title,
            activity.subtitle ?? null,
            activity.engineId,
            activity.status,
            activity.startsAt,
            activity.endsAt,
            JSON.stringify(activity.skin),
            JSON.stringify(activity.rules),
            JSON.stringify(activity.share),
            JSON.stringify(activity.prizes),
            JSON.stringify(activity.engineParams),
          ],
        );

        for (const prize of activity.prizes) {
          if (prize.kind === "none") {
            continue;
          }
          await client.query(
            `INSERT INTO prize_inventory (
               activity_id, prize_id, kind, weight, total_stock, remaining_stock
             ) VALUES ($1,$2,$3,$4,$5,$5)
             ON CONFLICT (activity_id, prize_id) DO NOTHING`,
            [
              activity.activityId,
              prize.prizeId,
              prize.kind,
              prize.weight,
              prize.totalStock,
            ],
          );
        }
      }

      for (const entry of this.seedLeaderboard) {
        await client.query(
          `INSERT INTO leaderboard_scores (
             activity_id, participant_id, display_name, best_score, achieved_at
           ) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (activity_id, participant_id) DO NOTHING`,
          [
            entry.activityId,
            entry.participantId,
            entry.displayName,
            entry.score,
            entry.achievedAt,
          ],
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    await this.syncRedisInventoryFromPostgres();
  }

  private async syncRedisInventoryFromPostgres(): Promise<void> {
    const res = await this.pool.query(
      `SELECT activity_id, prize_id, remaining_stock FROM prize_inventory`,
    );
    const RowSchema = z.object({
      activity_id: z.string(),
      prize_id: z.string(),
      remaining_stock: z.coerce.number().int().nonnegative(),
    });
    const pipeline = this.redis.pipeline();
    for (const rawRow of res.rows) {
      const row = RowSchema.parse(rawRow);
      pipeline.hset(
        `${this.keyPrefix}:stock:${row.activity_id}`,
        row.prize_id,
        String(row.remaining_stock),
      );
    }
    await pipeline.exec();
  }

  private async ensureLuaLoaded(): Promise<string> {
    if (this.luaScript !== null) {
      return this.luaScript;
    }
    const loaded = await readFile(DRAW_LUA_URL, "utf8");
    this.luaScript = loaded;
    return loaded;
  }

  private async loadActivity(
    activityId: ActivityId,
  ): Promise<ActivitySnapshot | null> {
    const res = await this.pool.query(
      `SELECT * FROM activities WHERE activity_id = $1`,
      [activityId],
    );
    const row = res.rows[0];
    return row !== undefined ? mapActivityRow(row) : null;
  }

  async listActivities(): Promise<StoreResult<ActivityListResponse>> {
    const res = await this.pool.query(
      `SELECT * FROM activities ORDER BY created_at ASC, activity_id ASC`,
    );
    const activities = res.rows.map((row) =>
      toActivitySummary(mapActivityRow(row)),
    );
    return ok({ activities });
  }

  async getActivityInit(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): Promise<StoreResult<ActivityInitResponse>> {
    const activity = await this.loadActivity(input.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' not found`,
      });
    }

    const nowMs = this.now();
    const dayKey = toBusinessDayKey(nowMs);
    const nowIso = toIsoDateTime(nowMs);

    const [quotaRes, invRes] = await Promise.all([
      this.pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN biz_date = $3::date THEN -delta ELSE 0 END), 0)::int AS used_today,
           COALESCE(SUM(-delta), 0)::int AS total_used
         FROM chance_ledger
         WHERE activity_id = $1 AND participant_id = $2`,
        [input.activityId, input.participant.participantId, dayKey],
      ),
      this.pool.query(
        `SELECT prize_id, remaining_stock
         FROM prize_inventory
         WHERE activity_id = $1`,
        [input.activityId],
      ),
      this.pool.query(
        `INSERT INTO activity_events (activity_id, participant_id, event_type, created_at)
         VALUES ($1, $2, 'init', $3)`,
        [input.activityId, input.participant.participantId, nowIso],
      ),
    ]);

    const quotaRow = CountRowSchema.parse(quotaRes.rows[0]);
    const stockByPrize = new Map<string, number>();
    for (const row of invRes.rows) {
      const mapped = mapInventoryRow(row);
      if (mapped.remainingStock !== null) {
        stockByPrize.set(mapped.prizeId, mapped.remainingStock);
      }
    }

    const prizeInventory: PrizeInventoryItem[] = activity.prizes.map((prize) => {
      if (prize.kind === "none") {
        return { prizeId: prize.prizeId, remainingStock: null };
      }
      return {
        prizeId: prize.prizeId,
        remainingStock: stockByPrize.get(prize.prizeId) ?? 0,
      };
    });

    return ok({
      activity,
      participant: input.participant,
      quota: {
        remainingPlaysToday: Math.max(
          0,
          activity.rules.maxPlaysPerDay - quotaRow.used_today,
        ),
        maxPlaysPerDay: activity.rules.maxPlaysPerDay,
        totalPlaysUsed: quotaRow.total_used,
      },
      prizeInventory,
      serverTime: toIsoDateTime(nowMs),
    });
  }

  async createSession(input: {
    readonly activityId: ActivityId;
    readonly participant: ParticipantProfile;
  }): Promise<StoreResult<CreateSessionResponse>> {
    const activity = await this.loadActivity(input.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' not found`,
      });
    }

    const nowMs = this.now();
    if (!isActivityWindowOpen(activity, nowMs)) {
      return fail({
        statusCode: 400,
        code: "ACTIVITY_INACTIVE",
        message: "Activity is not currently active",
      });
    }

    const dayKey = toBusinessDayKey(nowMs);
    const lockKey = `${input.activityId}:${input.participant.participantId}:${dayKey}`;
    const sessionId = this.idGenerator.nextSessionId();
    const playToken = this.idGenerator.nextPlayToken();
    const tokenHash = hashPlayToken(playToken);
    const issuedAt = toIsoDateTime(nowMs);
    const expiresAt = toIsoDateTime(nowMs + this.sessionTtlMs);

    const client = await this.pool.connect();
    let usedAfter = 0;
    try {
      await client.query("BEGIN");
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [lockKey]);

      const usedRes = await client.query(
        `SELECT COALESCE(SUM(-delta), 0)::int AS used_today
         FROM chance_ledger
         WHERE activity_id = $1 AND participant_id = $2 AND biz_date = $3::date`,
        [input.activityId, input.participant.participantId, dayKey],
      );
      const { used_today: usedToday } = UsedTodayRowSchema.parse(usedRes.rows[0]);
      if (usedToday >= activity.rules.maxPlaysPerDay) {
        await client.query("ROLLBACK");
        return fail({
          statusCode: 400,
          code: "NO_PLAYS_LEFT",
          message: "Daily play quota exhausted for this activity",
        });
      }

      await client.query(
        `INSERT INTO play_sessions (
           session_id, activity_id, participant_id, display_name, host_env,
           play_token_hash, state, issued_at, expires_at
         ) VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8)`,
        [
          sessionId,
          input.activityId,
          input.participant.participantId,
          input.participant.displayName,
          input.participant.hostEnv,
          tokenHash,
          issuedAt,
          expiresAt,
        ],
      );

      await client.query(
        `INSERT INTO chance_ledger (
           activity_id, participant_id, biz_date, delta, reason, ref_session_id
         ) VALUES ($1,$2,$3::date,-1,'session_consume',$4)`,
        [input.activityId, input.participant.participantId, dayKey, sessionId],
      );

      await client.query("COMMIT");
      usedAfter = usedToday + 1;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    const quotaKey = `${this.keyPrefix}:quota:${input.activityId}:${input.participant.participantId}:${dayKey}`;
    await this.redis.set(quotaKey, String(usedAfter), "EX", 48 * 60 * 60);

    return ok({
      sessionId,
      activityId: input.activityId,
      playToken,
      issuedAt,
      expiresAt,
      remainingPlaysToday: Math.max(0, activity.rules.maxPlaysPerDay - usedAfter),
    });
  }

  async finishSession(input: {
    readonly sessionId: SessionId;
    readonly participantId: ParticipantId;
    readonly playToken: PlayToken;
    readonly score: number;
    readonly durationMs: number;
    readonly metrics?: Readonly<Record<string, number>>;
  }): Promise<StoreResult<FinishSessionResponse>> {
    const sessRes = await this.pool.query(
      `SELECT * FROM play_sessions WHERE session_id = $1`,
      [input.sessionId],
    );
    const rawSess = sessRes.rows[0];
    if (rawSess === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Session '${input.sessionId}' not found`,
      });
    }

    const session = mapSessionRow(rawSess);
    if (
      session.participantId !== input.participantId ||
      session.playTokenHash !== hashPlayToken(input.playToken)
    ) {
      return fail({
        statusCode: 401,
        code: "INVALID_PLAY_TOKEN",
        message: "Play token does not match session",
      });
    }

    if (session.state !== "active") {
      return fail({
        statusCode: 409,
        code: "SESSION_ALREADY_FINISHED",
        message: "Session has already been finished",
      });
    }

    const nowMs = this.now();
    if (nowMs > session.expiresAtMs) {
      return fail({
        statusCode: 401,
        code: "INVALID_PLAY_TOKEN",
        message: "Play session has expired",
      });
    }

    const activity = await this.loadActivity(session.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${session.activityId}' not found`,
      });
    }

    const scoreCheck = validateScoreSubmission({
      score: input.score,
      durationMs: input.durationMs,
      serverElapsedMs: Math.max(0, nowMs - session.issuedAtMs),
    });
    if (!scoreCheck.ok) {
      return scoreCheck;
    }

    const acceptedScore = scoreCheck.value.acceptedScore;
    const eligibleForDraw = isScoreEligibleForDraw(activity, acceptedScore);
    const finishedAtIso = toIsoDateTime(nowMs);

    const client = await this.pool.connect();
    let bestScore = acceptedScore;
    let rank: number | null = null;
    try {
      await client.query("BEGIN");

      const updateRes = await client.query(
        `UPDATE play_sessions
         SET state = 'finished',
             accepted_score = $1,
             duration_ms = $2,
             eligible_for_draw = $3,
             finished_at = $4
         WHERE session_id = $5 AND state = 'active'`,
        [
          acceptedScore,
          input.durationMs,
          eligibleForDraw,
          finishedAtIso,
          session.sessionId,
        ],
      );
      if (updateRes.rowCount === 0) {
        await client.query("ROLLBACK");
        return fail({
          statusCode: 409,
          code: "SESSION_ALREADY_FINISHED",
          message: "Session has already been finished",
        });
      }

      const upsertRes = await client.query(
        `INSERT INTO leaderboard_scores (
           activity_id, participant_id, display_name, best_score, achieved_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,NOW())
         ON CONFLICT (activity_id, participant_id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           best_score = GREATEST(leaderboard_scores.best_score, EXCLUDED.best_score),
           achieved_at = CASE
             WHEN EXCLUDED.best_score > leaderboard_scores.best_score THEN EXCLUDED.achieved_at
             ELSE leaderboard_scores.achieved_at
           END,
           updated_at = NOW()
         RETURNING best_score`,
        [
          session.activityId,
          session.participantId,
          session.displayName,
          acceptedScore,
          finishedAtIso,
        ],
      );
      bestScore = ScoreRowSchema.parse(upsertRes.rows[0]).best_score;

      const rankRes = await client.query(
        `SELECT rank FROM (
           SELECT participant_id,
                  ROW_NUMBER() OVER (
                    ORDER BY best_score DESC, achieved_at ASC, participant_id ASC
                  ) AS rank
           FROM leaderboard_scores
           WHERE activity_id = $1
         ) ranked
         WHERE participant_id = $2`,
        [session.activityId, session.participantId],
      );
      if (rankRes.rows[0] !== undefined) {
        rank = RankRowSchema.parse(rankRes.rows[0]).rank;
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return ok({
      sessionId: session.sessionId,
      acceptedScore,
      bestScore,
      rank,
      eligibleForDraw,
    });
  }

  async draw(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
    readonly sessionId: SessionId;
    readonly playToken: PlayToken;
    readonly idempotencyKey: IdempotencyKey;
  }): Promise<StoreResult<DrawResponse>> {
    const luaScript = await this.ensureLuaLoaded();
    return executePostgresRedisDraw(
      {
        pool: this.pool,
        redis: this.redis,
        luaScript,
        keyPrefix: this.keyPrefix,
        now: this.now,
        rng: this.rng,
        idGenerator: this.idGenerator,
      },
      input,
    );
  }

  async getLeaderboard(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId | null;
    readonly limit: number;
  }): Promise<StoreResult<LeaderboardResponse>> {
    const activity = await this.loadActivity(input.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' not found`,
      });
    }

    const limit = Math.max(1, Math.min(input.limit, 100));
    const topRes = await this.pool.query(
      `SELECT
         ROW_NUMBER() OVER (ORDER BY best_score DESC, achieved_at ASC, participant_id ASC) AS rank,
         participant_id,
         display_name,
         best_score,
         achieved_at
       FROM leaderboard_scores
       WHERE activity_id = $1
       ORDER BY best_score DESC, achieved_at ASC, participant_id ASC
       LIMIT $2`,
      [input.activityId, limit],
    );
    const entries = topRes.rows.map((row) => mapLeaderboardRow(row));

    let self =
      input.participantId !== null
        ? (entries.find((e) => e.participantId === input.participantId) ?? null)
        : null;

    if (input.participantId !== null && self === null) {
      const selfRes = await this.pool.query(
        `SELECT rank, participant_id, display_name, best_score, achieved_at
         FROM (
           SELECT
             ROW_NUMBER() OVER (ORDER BY best_score DESC, achieved_at ASC, participant_id ASC) AS rank,
             participant_id,
             display_name,
             best_score,
             achieved_at
           FROM leaderboard_scores
           WHERE activity_id = $1
         ) ranked
         WHERE participant_id = $2`,
        [input.activityId, input.participantId],
      );
      if (selfRes.rows[0] !== undefined) {
        self = mapLeaderboardRow(selfRes.rows[0]);
      }
    }

    return ok({
      activityId: input.activityId,
      entries,
      self,
    });
  }

  async listMyPrizes(input: {
    readonly activityId: ActivityId;
    readonly participantId: ParticipantId;
  }): Promise<StoreResult<MyPrizesResponse>> {
    const activity = await this.loadActivity(input.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' not found`,
      });
    }

    const res = await this.pool.query(
      `SELECT *
       FROM prize_records
       WHERE activity_id = $1 AND participant_id = $2
       ORDER BY won_at DESC, record_id DESC`,
      [input.activityId, input.participantId],
    );

    return ok({
      activityId: input.activityId,
      records: res.rows.map((row) => mapPrizeRecordRow(row)),
    });
  }

  async submitLead(input: {
    readonly recordId: PrizeRecordId;
    readonly participantId: ParticipantId;
    readonly lead: LeadInfo;
  }): Promise<StoreResult<SubmitLeadResponse>> {
    const res = await this.pool.query(
      `SELECT * FROM prize_records WHERE record_id = $1`,
      [input.recordId],
    );
    const rawRow = res.rows[0];
    if (rawRow === undefined) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Prize record '${input.recordId}' not found`,
      });
    }

    const record = mapPrizeRecordRow(rawRow);
    if (record.participantId !== input.participantId) {
      return fail({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Cannot submit lead information for another participant's prize",
      });
    }

    if (record.kind !== "lead_capture") {
      return fail({
        statusCode: 400,
        code: "BAD_REQUEST",
        message: "This prize does not require lead submission",
      });
    }

    if (record.status === "lead_submitted" || record.status === "redeemed") {
      return fail({
        statusCode: 409,
        code: "LEAD_ALREADY_SUBMITTED",
        message: "Lead information has already been submitted for this prize",
      });
    }

    const validation = validateRequiredLeadFields(
      input.lead,
      record.requiredFields,
    );
    if (!validation.ok) {
      return fail({
        statusCode: 400,
        code: "LEAD_VALIDATION_FAILED",
        message: "Required lead fields are missing or invalid",
        details: {
          issues: validation.issues.map((issue) => ({
            field: issue.field,
            reason: issue.reason,
          })),
        },
      });
    }

    const submittedAt = toIsoDateTime(this.now());
    const updateRes = await this.pool.query(
      `UPDATE prize_records
       SET status = 'lead_submitted', lead_info = $1::jsonb, submitted_at = $2
       WHERE record_id = $3 AND status = 'pending_lead'
       RETURNING *`,
      [JSON.stringify(validation.lead), submittedAt, input.recordId],
    );
    if (updateRes.rows[0] === undefined) {
      return fail({
        statusCode: 409,
        code: "LEAD_ALREADY_SUBMITTED",
        message: "Lead information has already been submitted for this prize",
      });
    }

    const updated = LeadSubmittedPrizeRecordSchema.parse(
      mapPrizeRecordRow(updateRes.rows[0]),
    );
    return ok({ record: updated });
  }

  async verifyRedeemCode(input: {
    readonly code: RedeemCode;
    readonly operatorId: string;
  }): Promise<StoreResult<VerifyRedeemResponse>> {
    const normalized = normalizeRedeemCode(input.code);
    const nowMs = this.now();
    const redeemedAt = toIsoDateTime(nowMs);

    const atomicRes = await this.pool.query(
      `UPDATE prize_records
       SET status = 'redeemed', redeemed_at = $1, operator_id = $2
       WHERE redeem_code = $3 AND status = 'issued' AND expires_at >= $1::timestamptz
       RETURNING *`,
      [redeemedAt, input.operatorId, normalized],
    );

    if (atomicRes.rows[0] !== undefined) {
      const updated = RedeemedPrizeRecordSchema.parse(
        mapPrizeRecordRow(atomicRes.rows[0]),
      );
      return ok({ verified: true, record: updated });
    }

    const existingRes = await this.pool.query(
      `SELECT * FROM prize_records WHERE redeem_code = $1`,
      [normalized],
    );
    if (existingRes.rows[0] === undefined) {
      return fail({
        statusCode: 404,
        code: "REDEEM_CODE_NOT_FOUND",
        message: `Redeem code '${normalized}' not found`,
      });
    }

    const existing = mapPrizeRecordRow(existingRes.rows[0]);
    if (existing.status === "redeemed") {
      return fail({
        statusCode: 409,
        code: "REDEEM_CODE_ALREADY_REDEEMED",
        message: `Redeem code '${normalized}' has already been redeemed`,
      });
    }

    if (existing.status === "issued" && nowMs > Date.parse(existing.expiresAt)) {
      return fail({
        statusCode: 400,
        code: "REDEEM_CODE_EXPIRED",
        message: `Redeem code '${normalized}' has expired`,
      });
    }

    return fail({
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Prize record cannot be verified with a redeem code",
    });
  }

  async getActivityForAdmin(input: {
    readonly activityId: ActivityId;
  }): Promise<StoreResult<AdminGetActivityResponse>> {
    const activity = await this.loadActivity(input.activityId);
    if (activity === null) {
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Activity '${input.activityId}' not found`,
      });
    }

    const invRes = await this.pool.query(
      `SELECT prize_id, remaining_stock
       FROM prize_inventory
       WHERE activity_id = $1`,
      [input.activityId],
    );

    const stockByPrize = new Map<string, number>();
    for (const row of invRes.rows) {
      const mapped = mapInventoryRow(row);
      if (mapped.remainingStock !== null) {
        stockByPrize.set(mapped.prizeId, mapped.remainingStock);
      }
    }

    const prizeInventory: PrizeInventoryItem[] = activity.prizes.map((prize) => {
      if (prize.kind === "none") {
        return { prizeId: prize.prizeId, remainingStock: null };
      }
      return {
        prizeId: prize.prizeId,
        remainingStock: stockByPrize.get(prize.prizeId) ?? 0,
      };
    });

    return ok({
      activity,
      prizeInventory,
    });
  }

  async upsertActivity(input: {
    readonly activity: ActivitySnapshot;
    readonly mode: "create" | "update";
  }): Promise<StoreResult<AdminActivityResponse>> {
    const validated = validateActivityForUpsert(input.activity);
    if (!validated.ok) {
      return validated;
    }

    const activity = validated.value;
    const params = [
      activity.activityId,
      activity.title,
      activity.subtitle ?? null,
      activity.engineId,
      activity.status,
      activity.startsAt,
      activity.endsAt,
      JSON.stringify(activity.skin),
      JSON.stringify(activity.rules),
      JSON.stringify(activity.share),
      JSON.stringify(activity.prizes),
      JSON.stringify(activity.engineParams),
    ];

    const redisEntries: { readonly prizeId: string; readonly remainingStock: number }[] = [];
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      if (input.mode === "create") {
        try {
          await client.query(ADMIN_ACTIVITY_INSERT_SQL, params);
        } catch (error) {
          if (isPgUniqueViolation(error)) {
            await client.query("ROLLBACK");
            return fail({
              statusCode: 409,
              code: "CONFLICT",
              message: `Activity '${activity.activityId}' already exists`,
            });
          }
          throw error;
        }
      } else {
        const lockRes = await client.query(
          `SELECT activity_id FROM activities WHERE activity_id = $1 FOR UPDATE`,
          [activity.activityId],
        );
        if (lockRes.rowCount === 0) {
          await client.query("ROLLBACK");
          return fail({
            statusCode: 404,
            code: "NOT_FOUND",
            message: `Activity '${activity.activityId}' not found`,
          });
        }
        await client.query(
          `SELECT prize_id FROM prize_inventory WHERE activity_id = $1 FOR UPDATE`,
          [activity.activityId],
        );
        await client.query(ADMIN_ACTIVITY_UPDATE_SQL, params);
      }

      const wonRes = await client.query(
        `SELECT prize_id, COUNT(*)::int AS won_count
         FROM prize_records
         WHERE activity_id = $1
         GROUP BY prize_id`,
        [activity.activityId],
      );
      const wonByPrize = new Map<string, number>();
      for (const rawRow of wonRes.rows) {
        const row = WonByPrizeRowSchema.parse(rawRow);
        wonByPrize.set(row.prize_id, row.won_count);
      }

      const stockedPrizes = activity.prizes.filter(
        (prize) => prize.kind !== "none",
      );
      const activePrizeIds = stockedPrizes.map((prize) => prize.prizeId);

      if (activePrizeIds.length > 0) {
        await client.query(
          `DELETE FROM prize_inventory
           WHERE activity_id = $1 AND NOT (prize_id = ANY($2::varchar[]))`,
          [activity.activityId, activePrizeIds],
        );
      } else {
        await client.query(
          `DELETE FROM prize_inventory WHERE activity_id = $1`,
          [activity.activityId],
        );
      }

      for (const prize of stockedPrizes) {
        const wonCount = wonByPrize.get(prize.prizeId) ?? 0;
        const remainingStock = computeRemainingStockAfterUpsert(
          prize.totalStock,
          wonCount,
        );
        await client.query(
          `INSERT INTO prize_inventory (
             activity_id, prize_id, kind, weight, total_stock, remaining_stock, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,NOW())
           ON CONFLICT (activity_id, prize_id) DO UPDATE SET
             kind = EXCLUDED.kind,
             weight = EXCLUDED.weight,
             total_stock = EXCLUDED.total_stock,
             remaining_stock = EXCLUDED.remaining_stock,
             updated_at = NOW()`,
          [
            activity.activityId,
            prize.prizeId,
            prize.kind,
            prize.weight,
            prize.totalStock,
            remainingStock,
          ],
        );
        redisEntries.push({
          prizeId: prize.prizeId,
          remainingStock,
        });
      }

      const stockKey = `${this.keyPrefix}:stock:${activity.activityId}`;
      const tx = this.redis.multi();
      tx.del(stockKey);
      if (redisEntries.length > 0) {
        const hashArgs: string[] = [];
        for (const entry of redisEntries) {
          hashArgs.push(entry.prizeId, String(entry.remainingStock));
        }
        tx.hset(stockKey, ...hashArgs);
      }
      const execResults = await tx.exec();
      if (execResults === null) {
        throw new Error(
          `Redis transaction aborted while syncing stock for '${activity.activityId}'`,
        );
      }
      for (const [err] of execResults) {
        if (err !== null) {
          throw err;
        }
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return ok({
      activity,
      created: input.mode === "create",
    });
  }

  async getAnalyticsFunnel(input: {
    readonly activityId: ActivityId | null;
  }): Promise<StoreResult<ActivityAnalyticsFunnelResponse>> {
    const generatedAt = toIsoDateTime(this.now());

    if (input.activityId !== null) {
      const activity = await this.loadActivity(input.activityId);
      if (activity === null) {
        return fail({
          statusCode: 404,
          code: "NOT_FOUND",
          message: `Activity '${input.activityId}' not found`,
        });
      }

      const [initRes, sessRes, prizeAggRes, uniqueRes, invRes, statsRes] =
        await Promise.all([
          this.pool.query(
            `SELECT COUNT(*)::int AS init_count
             FROM activity_events
             WHERE activity_id = $1 AND event_type = 'init'`,
            [input.activityId],
          ),
          this.pool.query(
            `SELECT
               COUNT(*)::int AS session_count,
               COUNT(*) FILTER (WHERE state IN ('finished', 'drawn'))::int AS finished_count,
               COUNT(*) FILTER (WHERE eligible_for_draw IS TRUE OR state = 'drawn')::int AS eligible_count,
               COUNT(*) FILTER (WHERE state = 'drawn')::int AS drawn_count
             FROM play_sessions
             WHERE activity_id = $1`,
            [input.activityId],
          ),
          this.pool.query(
            `SELECT
               COUNT(*)::int AS won_count,
               COUNT(*) FILTER (WHERE status = 'lead_submitted' OR lead_info IS NOT NULL)::int AS lead_submitted_count,
               COUNT(*) FILTER (WHERE status = 'redeemed')::int AS redeemed_count
             FROM prize_records
             WHERE activity_id = $1`,
            [input.activityId],
          ),
          this.pool.query(
            `SELECT COUNT(DISTINCT participant_id)::int AS unique_participants
             FROM (
               SELECT participant_id FROM activity_events WHERE activity_id = $1
               UNION
               SELECT participant_id FROM play_sessions WHERE activity_id = $1
             ) participants`,
            [input.activityId],
          ),
          this.pool.query(
            `SELECT prize_id, remaining_stock
             FROM prize_inventory
             WHERE activity_id = $1`,
            [input.activityId],
          ),
          this.pool.query(
            `SELECT
               prize_id,
               MAX(prize_name) AS prize_name,
               MAX(kind) AS kind,
               COUNT(*)::int AS won_count,
               COUNT(*) FILTER (WHERE status = 'redeemed')::int AS redeemed_count
             FROM prize_records
             WHERE activity_id = $1
             GROUP BY prize_id`,
            [input.activityId],
          ),
        ]);

      const initRow = InitCountRowSchema.parse(initRes.rows[0]);
      const sessRow = SessionFunnelRowSchema.parse(sessRes.rows[0]);
      const prizeRow = PrizeFunnelRowSchema.parse(prizeAggRes.rows[0]);
      const uniqueRow = UniqueParticipantsRowSchema.parse(uniqueRes.rows[0]);

      const stockByPrize = new Map<string, number>();
      for (const row of invRes.rows) {
        const mapped = mapInventoryRow(row);
        if (mapped.remainingStock !== null) {
          stockByPrize.set(mapped.prizeId, mapped.remainingStock);
        }
      }

      const statsByPrize = new Map<
        string,
        {
          readonly prizeId: PrizeRecordStatsEntry["prizeId"];
          readonly prizeName: string;
          readonly kind: "redeem_code" | "lead_capture";
          readonly wonCount: number;
          readonly redeemedCount: number;
        }
      >();
      for (const rawRow of statsRes.rows) {
        const row = SinglePrizeRecordStatsRowSchema.parse(rawRow);
        statsByPrize.set(row.prize_id, {
          prizeId: row.prize_id,
          prizeName: row.prize_name,
          kind: row.kind,
          wonCount: row.won_count,
          redeemedCount: row.redeemed_count,
        });
      }

      const steps = buildAnalyticsFunnelSteps({
        init: initRow.init_count,
        session: sessRow.session_count,
        finished: sessRow.finished_count,
        eligible: sessRow.eligible_count,
        drawn: sessRow.drawn_count,
        won: prizeRow.won_count,
        lead_submitted: prizeRow.lead_submitted_count,
        redeemed: prizeRow.redeemed_count,
      });

      const configuredPrizeIds = new Set<string>();
      const prizeBreakdown: AnalyticsPrizeBreakdown[] = activity.prizes.map(
        (prize) => {
          configuredPrizeIds.add(prize.prizeId);
          const stats = statsByPrize.get(prize.prizeId);
          return {
            prizeId: prize.prizeId,
            name: prize.name,
            kind: prize.kind,
            weight: prize.weight,
            totalStock: prize.kind === "none" ? null : prize.totalStock,
            remainingStock:
              prize.kind === "none"
                ? null
                : (stockByPrize.get(prize.prizeId) ?? 0),
            wonCount: stats?.wonCount ?? 0,
            redeemedCount: stats?.redeemedCount ?? 0,
          };
        },
      );
      const removedHistoricalPrizes = Array.from(statsByPrize.values())
        .filter((stat) => stat.wonCount > 0 && !configuredPrizeIds.has(stat.prizeId))
        .sort((a, b) => {
          if (b.wonCount !== a.wonCount) {
            return b.wonCount - a.wonCount;
          }
          return a.prizeId.localeCompare(b.prizeId);
        });
      for (const removed of removedHistoricalPrizes) {
        prizeBreakdown.push({
          prizeId: removed.prizeId,
          name: removed.prizeName,
          kind: removed.kind,
          weight: 0,
          totalStock: null,
          remainingStock: null,
          wonCount: removed.wonCount,
          redeemedCount: removed.redeemedCount,
        });
      }

      return ok({
        activityId: activity.activityId,
        title: activity.title,
        totalActivities: 1,
        uniqueParticipants: uniqueRow.unique_participants,
        steps,
        prizeBreakdown,
        generatedAt,
      });
    }

    const [
      activitiesRes,
      initRes,
      sessRes,
      prizeAggRes,
      uniqueRes,
      invRes,
      statsRes,
    ] = await Promise.all([
      this.pool.query(
        `SELECT * FROM activities ORDER BY created_at ASC, activity_id ASC`,
      ),
      this.pool.query(
        `SELECT COUNT(*)::int AS init_count
         FROM activity_events
         WHERE event_type = 'init'`,
      ),
      this.pool.query(
        `SELECT
           COUNT(*)::int AS session_count,
           COUNT(*) FILTER (WHERE state IN ('finished', 'drawn'))::int AS finished_count,
           COUNT(*) FILTER (WHERE eligible_for_draw IS TRUE OR state = 'drawn')::int AS eligible_count,
           COUNT(*) FILTER (WHERE state = 'drawn')::int AS drawn_count
         FROM play_sessions`,
      ),
      this.pool.query(
        `SELECT
           COUNT(*)::int AS won_count,
           COUNT(*) FILTER (WHERE status = 'lead_submitted' OR lead_info IS NOT NULL)::int AS lead_submitted_count,
           COUNT(*) FILTER (WHERE status = 'redeemed')::int AS redeemed_count
         FROM prize_records`,
      ),
      this.pool.query(
        `SELECT COUNT(DISTINCT participant_id)::int AS unique_participants
         FROM (
           SELECT participant_id FROM activity_events
           UNION
           SELECT participant_id FROM play_sessions
         ) participants`,
      ),
      this.pool.query(
        `SELECT activity_id, prize_id, remaining_stock FROM prize_inventory`,
      ),
      this.pool.query(
        `SELECT
           activity_id,
           prize_id,
           MAX(prize_name) AS prize_name,
           MAX(kind) AS kind,
           COUNT(*)::int AS won_count,
           COUNT(*) FILTER (WHERE status = 'redeemed')::int AS redeemed_count
         FROM prize_records
         GROUP BY activity_id, prize_id`,
      ),
    ]);

    const activities = activitiesRes.rows.map((row) => mapActivityRow(row));
    const initRow = InitCountRowSchema.parse(initRes.rows[0]);
    const sessRow = SessionFunnelRowSchema.parse(sessRes.rows[0]);
    const prizeRow = PrizeFunnelRowSchema.parse(prizeAggRes.rows[0]);
    const uniqueRow = UniqueParticipantsRowSchema.parse(uniqueRes.rows[0]);

    const remainingStockByActivityPrize = new Map<string, number>();
    for (const rawRow of invRes.rows) {
      const row = GlobalInventoryRowSchema.parse(rawRow);
      remainingStockByActivityPrize.set(
        `${row.activity_id}::${row.prize_id}`,
        row.remaining_stock,
      );
    }

    const recordStats: PrizeRecordStatsEntry[] = statsRes.rows.map((rawRow) => {
      const row = GlobalPrizeRecordStatsRowSchema.parse(rawRow);
      return {
        activityId: row.activity_id,
        prizeId: row.prize_id,
        prizeName: row.prize_name,
        kind: row.kind,
        wonCount: row.won_count,
        redeemedCount: row.redeemed_count,
      };
    });

    const steps = buildAnalyticsFunnelSteps({
      init: initRow.init_count,
      session: sessRow.session_count,
      finished: sessRow.finished_count,
      eligible: sessRow.eligible_count,
      drawn: sessRow.drawn_count,
      won: prizeRow.won_count,
      lead_submitted: prizeRow.lead_submitted_count,
      redeemed: prizeRow.redeemed_count,
    });

    const prizeBreakdown = buildGlobalPrizeBreakdown({
      activities,
      remainingStockByActivityPrize,
      recordStats,
    });

    return ok({
      activityId: null,
      title: GLOBAL_FUNNEL_TITLE,
      totalActivities: activities.length,
      uniqueParticipants: uniqueRow.unique_participants,
      steps,
      prizeBreakdown,
      generatedAt,
    });
  }

  getRedisClient(): Redis {
    return this.redis;
  }

  getKeyPrefix(): string {
    return this.keyPrefix;
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    await Promise.allSettled([this.redis.quit(), this.pool.end()]);
  }
}
