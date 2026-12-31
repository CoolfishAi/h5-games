import type { Pool, PoolClient, QueryResult } from "pg";
import type { Redis } from "ioredis";
import { z } from "zod";
import {
  DrawResponseSchema,
  type ActivityId,
  type ActivitySnapshot,
  type DrawOutcome,
  type DrawResponse,
  type IdempotencyKey,
  type IssuedPrizeRecord,
  type ParticipantId,
  type PendingLeadPrizeRecord,
  type PlayToken,
  type PrizeConfig,
  type PrizeId,
  type SessionId,
} from "@h5-games/contract";
import { fail, ok, type StoreResult } from "../domain/errors.js";
import {
  isActivityWindowOpen,
  toBusinessDayKey,
  toIsoDateTime,
  type IdGenerator,
} from "./game-store.js";
import {
  LuaDrawResultSchema,
  hashPlayToken,
  isPgUniqueViolation,
  mapActivityRow,
  mapSessionRow,
  type LuaDrawDecision,
} from "./pg-mappers.js";

const IdempotencyRowSchema = z.object({
  session_id: z.string(),
  response_payload: z.unknown(),
});

const IDEMPOTENCY_TTL_SEC = 7 * 24 * 60 * 60;
const QUOTA_TTL_SEC = 48 * 60 * 60;
const MAX_REDEEM_CODE_RETRIES = 5;

interface SqlQueryable {
  query(text: string, values?: unknown[]): Promise<QueryResult>;
}

export interface ExecuteDrawDeps {
  readonly pool: Pool;
  readonly redis: Redis;
  readonly luaScript: string;
  readonly keyPrefix: string;
  readonly now: () => number;
  readonly rng: () => number;
  readonly idGenerator: IdGenerator;
}

export interface ExecuteDrawInput {
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly sessionId: SessionId;
  readonly playToken: PlayToken;
  readonly idempotencyKey: IdempotencyKey;
}

function buildMissOutcome(
  activity: ActivitySnapshot,
  prizeId: PrizeId | null,
): DrawOutcome {
  const matched =
    prizeId !== null
      ? activity.prizes.find((prize) => prize.prizeId === prizeId)
      : activity.prizes.find((prize) => prize.kind === "none");
  return {
    kind: "miss",
    prizeId: matched?.prizeId ?? null,
    prizeName: matched?.name ?? "谢谢参与",
    message: "差一点就中奖啦，下次好运降临！",
  };
}

async function lookupCachedDraw(
  db: SqlQueryable,
  activityId: ActivityId,
  participantId: ParticipantId,
  idempotencyKey: IdempotencyKey,
  expectedSessionId: SessionId,
): Promise<StoreResult<DrawResponse> | null> {
  const res = await db.query(
    `SELECT session_id, response_payload
     FROM draw_idempotency
     WHERE activity_id = $1 AND participant_id = $2 AND idempotency_key = $3`,
    [activityId, participantId, idempotencyKey],
  );
  const firstRow = res.rows[0];
  if (firstRow === undefined) {
    return null;
  }
  const parsed = IdempotencyRowSchema.parse(firstRow);
  if (parsed.session_id !== expectedSessionId) {
    return fail({
      statusCode: 409,
      code: "IDEMPOTENCY_CONFLICT",
      message: "Idempotency key already used for a different session",
    });
  }
  const response = DrawResponseSchema.parse(parsed.response_payload);
  return ok({ ...response, replayed: true });
}

async function insertIssuedRedeemRecord(input: {
  readonly client: PoolClient;
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly prize: Extract<PrizeConfig, { kind: "redeem_code" }>;
  readonly wonAtIso: ReturnType<typeof toIsoDateTime>;
  readonly idGenerator: IdGenerator;
}): Promise<IssuedPrizeRecord> {
  const recordId = input.idGenerator.nextPrizeRecordId();

  for (let attempt = 0; attempt < MAX_REDEEM_CODE_RETRIES; attempt += 1) {
    const redeemCode = input.idGenerator.nextRedeemCode();
    try {
      await input.client.query(
        `INSERT INTO prize_records (
           record_id, activity_id, participant_id, prize_id, prize_name,
           prize_image_url, kind, status, redeem_code, instructions,
           expires_at, won_at
         ) VALUES ($1,$2,$3,$4,$5,$6,'redeem_code','issued',$7,$8,$9,$10)`,
        [
          recordId,
          input.activityId,
          input.participantId,
          input.prize.prizeId,
          input.prize.name,
          input.prize.imageUrl,
          redeemCode,
          input.prize.instructions,
          input.prize.expiresAt,
          input.wonAtIso,
        ],
      );
      return {
        recordId,
        activityId: input.activityId,
        participantId: input.participantId,
        prizeId: input.prize.prizeId,
        prizeName: input.prize.name,
        prizeImageUrl: input.prize.imageUrl,
        wonAt: input.wonAtIso,
        status: "issued",
        kind: "redeem_code",
        redeemCode,
        instructions: input.prize.instructions,
        expiresAt: input.prize.expiresAt,
      };
    } catch (error) {
      if (
        isPgUniqueViolation(error, "uq_prize_records_redeem_code") &&
        attempt < MAX_REDEEM_CODE_RETRIES - 1
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Exhausted unique redeem code generation attempts");
}

async function insertPendingLeadRecord(input: {
  readonly client: PoolClient;
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly prize: Extract<PrizeConfig, { kind: "lead_capture" }>;
  readonly wonAtIso: ReturnType<typeof toIsoDateTime>;
  readonly idGenerator: IdGenerator;
}): Promise<PendingLeadPrizeRecord> {
  const recordId = input.idGenerator.nextPrizeRecordId();
  await input.client.query(
    `INSERT INTO prize_records (
       record_id, activity_id, participant_id, prize_id, prize_name,
       prize_image_url, kind, status, required_fields, won_at
     ) VALUES ($1,$2,$3,$4,$5,$6,'lead_capture','pending_lead',$7::jsonb,$8)`,
    [
      recordId,
      input.activityId,
      input.participantId,
      input.prize.prizeId,
      input.prize.name,
      input.prize.imageUrl,
      JSON.stringify(input.prize.requiredFields),
      input.wonAtIso,
    ],
  );

  return {
    recordId,
    activityId: input.activityId,
    participantId: input.participantId,
    prizeId: input.prize.prizeId,
    prizeName: input.prize.name,
    prizeImageUrl: input.prize.imageUrl,
    wonAt: input.wonAtIso,
    status: "pending_lead",
    kind: "lead_capture",
    requiredFields: input.prize.requiredFields,
  };
}

async function settleDecisionInPostgres(params: {
  readonly deps: ExecuteDrawDeps;
  readonly input: ExecuteDrawInput;
  readonly activity: ActivitySnapshot;
  readonly decision: LuaDrawDecision;
  readonly nowMs: number;
}): Promise<StoreResult<DrawResponse>> {
  const { deps, input, activity, decision, nowMs } = params;
  const matchedPrize =
    decision.prizeId !== null
      ? activity.prizes.find((prize) => prize.prizeId === decision.prizeId)
      : undefined;

  const client = await deps.pool.connect();
  try {
    await client.query("BEGIN");

    // Serialize all concurrent/retrying settlement attempts for this session.
    const lockedRes = await client.query(
      `SELECT * FROM play_sessions WHERE session_id = $1 FOR UPDATE`,
      [input.sessionId],
    );
    const rawLocked = lockedRes.rows[0];
    if (rawLocked === undefined) {
      await client.query("ROLLBACK");
      return fail({
        statusCode: 404,
        code: "NOT_FOUND",
        message: `Session '${input.sessionId}' not found`,
      });
    }

    const committedReplay = await lookupCachedDraw(
      client,
      input.activityId,
      input.participantId,
      input.idempotencyKey,
      input.sessionId,
    );
    if (committedReplay !== null) {
      await client.query("COMMIT");
      return committedReplay;
    }

    const lockedSession = mapSessionRow(rawLocked);
    if (lockedSession.state === "drawn") {
      await client.query("ROLLBACK");
      return fail({
        statusCode: 409,
        code: "IDEMPOTENCY_CONFLICT",
        message: "Session has already completed a draw with another idempotency key",
      });
    }

    const wonAtIso = toIsoDateTime(nowMs);
    let outcome: DrawOutcome;
    let ghostDepletedPrizeId: PrizeId | null = null;

    if (
      decision.kind === "none" ||
      matchedPrize === undefined ||
      matchedPrize.kind === "none"
    ) {
      outcome = buildMissOutcome(activity, matchedPrize?.prizeId ?? null);
    } else {
      const decRes = await client.query(
        `UPDATE prize_inventory
         SET remaining_stock = remaining_stock - 1, updated_at = NOW()
         WHERE activity_id = $1 AND prize_id = $2 AND remaining_stock > 0
         RETURNING remaining_stock`,
        [input.activityId, matchedPrize.prizeId],
      );
      if (decRes.rowCount === 0) {
        ghostDepletedPrizeId = matchedPrize.prizeId;
        outcome = buildMissOutcome(activity, null);
      } else if (matchedPrize.kind === "redeem_code") {
        const record = await insertIssuedRedeemRecord({
          client,
          activityId: input.activityId,
          participantId: input.participantId,
          prize: matchedPrize,
          wonAtIso,
          idGenerator: deps.idGenerator,
        });
        outcome = { kind: "win", record };
      } else {
        const record = await insertPendingLeadRecord({
          client,
          activityId: input.activityId,
          participantId: input.participantId,
          prize: matchedPrize,
          wonAtIso,
          idGenerator: deps.idGenerator,
        });
        outcome = { kind: "win", record };
      }
    }

    const updatedSess = await client.query(
      `UPDATE play_sessions
       SET state = 'drawn', draw_id = $1, idempotency_key = $2, drawn_at = $3
       WHERE session_id = $4 AND state IN ('active', 'finished')`,
      [decision.drawId, input.idempotencyKey, wonAtIso, input.sessionId],
    );
    if (updatedSess.rowCount === 0) {
      throw new Error("Session transitioned concurrently before draw commit");
    }

    const drawResponse: DrawResponse = DrawResponseSchema.parse({
      drawId: decision.drawId,
      idempotencyKey: input.idempotencyKey,
      replayed: false,
      outcome,
      remainingPlaysToday: decision.remainingPlaysToday,
    });

    await client.query(
      `INSERT INTO draw_idempotency (
         activity_id, participant_id, idempotency_key, session_id, draw_id, response_payload
       ) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
      [
        input.activityId,
        input.participantId,
        input.idempotencyKey,
        input.sessionId,
        decision.drawId,
        JSON.stringify(drawResponse),
      ],
    );

    await client.query("COMMIT");
    if (ghostDepletedPrizeId !== null) {
      try {
        await deps.redis.hset(
          `${deps.keyPrefix}:stock:${input.activityId}`,
          ghostDepletedPrizeId,
          "0",
        );
      } catch {
        // Best-effort self-heal for transient ghost stock after PG miss commit.
      }
    }
    return ok(drawResponse);
  } catch (error) {
    await client.query("ROLLBACK");
    // Intentionally do NOT roll back Redis stock or idempotency keys:
    // Redis Lua acts as a forward-only decision log so any retry converges
    // onto the exact same draw decision via PostgreSQL FOR UPDATE above.
    throw error;
  } finally {
    client.release();
  }
}

export async function executePostgresRedisDraw(
  deps: ExecuteDrawDeps,
  input: ExecuteDrawInput,
): Promise<StoreResult<DrawResponse>> {
  const sessionRes = await deps.pool.query(
    `SELECT * FROM play_sessions WHERE session_id = $1`,
    [input.sessionId],
  );
  const rawSession = sessionRes.rows[0];
  if (rawSession === undefined) {
    return fail({
      statusCode: 404,
      code: "NOT_FOUND",
      message: `Session '${input.sessionId}' not found`,
    });
  }
  const session = mapSessionRow(rawSession);

  if (
    session.activityId !== input.activityId ||
    session.participantId !== input.participantId ||
    session.playTokenHash !== hashPlayToken(input.playToken)
  ) {
    return fail({
      statusCode: 401,
      code: "INVALID_PLAY_TOKEN",
      message: "Session token is invalid for this participant or activity",
    });
  }

  const existingReplay = await lookupCachedDraw(
    deps.pool,
    input.activityId,
    input.participantId,
    input.idempotencyKey,
    input.sessionId,
  );
  if (existingReplay !== null) {
    return existingReplay;
  }

  if (session.state === "drawn") {
    return fail({
      statusCode: 409,
      code: "IDEMPOTENCY_CONFLICT",
      message: "Session has already completed a draw with another idempotency key",
    });
  }

  const activityRes = await deps.pool.query(
    `SELECT * FROM activities WHERE activity_id = $1`,
    [input.activityId],
  );
  const rawActivity = activityRes.rows[0];
  if (rawActivity === undefined) {
    return fail({
      statusCode: 404,
      code: "NOT_FOUND",
      message: `Activity '${input.activityId}' not found`,
    });
  }
  const activity = mapActivityRow(rawActivity);

  const nowMs = deps.now();
  if (!isActivityWindowOpen(activity, nowMs)) {
    return fail({
      statusCode: 400,
      code: "ACTIVITY_INACTIVE",
      message: "Activity is not currently active",
    });
  }

  if (nowMs > session.expiresAtMs) {
    return fail({
      statusCode: 401,
      code: "INVALID_PLAY_TOKEN",
      message: "Play session has expired",
    });
  }

  const minScoreToDraw = activity.rules.minScoreToDraw ?? 0;
  if (minScoreToDraw > 0) {
    if (session.state !== "finished" || !session.eligibleForDraw) {
      return fail({
        statusCode: 400,
        code: "SCORE_THRESHOLD_NOT_MET",
        message: `Score must reach at least ${minScoreToDraw} before drawing`,
        details: {
          minScoreToDraw,
          currentState: session.state,
          acceptedScore: session.state === "finished" ? session.acceptedScore : 0,
        },
      });
    }
  }

  const dayKey = toBusinessDayKey(nowMs);
  const idempKey = `${deps.keyPrefix}:idemp:${input.activityId}:${input.participantId}:${input.idempotencyKey}`;
  const sessDrawnKey = `${deps.keyPrefix}:sess_drawn:${input.sessionId}`;
  const quotaKey = `${deps.keyPrefix}:quota:${input.activityId}:${input.participantId}:${dayKey}`;
  const stockKey = `${deps.keyPrefix}:stock:${input.activityId}`;

  const drawId = deps.idGenerator.nextDrawId();
  const candidates = activity.prizes.map((prize) => ({
    prizeId: prize.prizeId,
    kind: prize.kind,
    weight: prize.weight,
  }));

  const rawLuaOutput = await deps.redis.eval(
    deps.luaScript,
    4,
    idempKey,
    sessDrawnKey,
    quotaKey,
    stockKey,
    input.sessionId,
    input.idempotencyKey,
    drawId,
    String(activity.rules.maxPlaysPerDay),
    "0",
    String(deps.rng()),
    String(IDEMPOTENCY_TTL_SEC),
    String(QUOTA_TTL_SEC),
    JSON.stringify(candidates),
  );

  const luaJson: unknown =
    typeof rawLuaOutput === "string" ? JSON.parse(rawLuaOutput) : rawLuaOutput;
  const luaResult = LuaDrawResultSchema.parse(luaJson);

  switch (luaResult.status) {
    case "CONFLICT":
      return fail({
        statusCode: 409,
        code: "IDEMPOTENCY_CONFLICT",
        message: "Session or idempotency key conflict during draw",
      });
    case "REJECT":
      return fail({
        statusCode: 400,
        code: "NO_PLAYS_LEFT",
        message: "Daily play quota exhausted for this activity",
      });
    case "OK":
      return settleDecisionInPostgres({
        deps,
        input,
        activity,
        decision: luaResult,
        nowMs,
      });
    case "REPLAY":
      return settleDecisionInPostgres({
        deps,
        input,
        activity,
        decision: luaResult.payload,
        nowMs,
      });
    default: {
      const _exhaustive: never = luaResult;
      return _exhaustive;
    }
  }
}
