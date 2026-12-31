import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ActivityAnalyticsFunnelResponseSchema,
  ActivityInitResponseSchema,
  ActivitySnapshotSchema,
  AdminActivityResponseSchema,
  AdminGetActivityResponseSchema,
  ApiErrorSchema,
  CreateSessionResponseSchema,
  DrawResponseSchema,
  FinishSessionResponseSchema,
  LeaderboardResponseSchema,
  MyPrizesResponseSchema,
  SubmitLeadResponseSchema,
  VerifyRedeemResponseSchema,
  type ActivitySnapshot,
} from "@h5-games/contract";
import { createApiServer } from "../src/app.js";
import { RedisRateLimiter } from "../src/http/rate-limiter.js";
import {
  ACTIVITY_UPSERT_SQL,
  PostgresRedisGameStore,
} from "../src/store/postgres-redis-store.js";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://h5games:h5games_dev@127.0.0.1:5432/h5games";
const REDIS_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const REQUIRE_DOCKER_DB = process.env.REQUIRE_DOCKER_DB === "1";

async function probeDockerDb(): Promise<boolean> {
  const pool = new Pool({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 1500,
  });
  const redis = new Redis(REDIS_URL, {
    connectTimeout: 1500,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  redis.on("error", () => {
    // Handled by ping rejection below.
  });

  try {
    await pool.query("SELECT 1");
    const pong = await redis.ping();
    return pong === "PONG";
  } catch {
    return false;
  } finally {
    await Promise.allSettled([redis.quit(), pool.end()]);
  }
}

function makeTestActivity(input: {
  readonly activityId: string;
  readonly engineId: string;
  readonly minScoreToDraw?: number;
  readonly engineParams?: Readonly<Record<string, unknown>>;
  readonly share?: {
    readonly title: string;
    readonly description: string;
    readonly imageUrl: string;
  };
  readonly prizes: readonly Record<string, unknown>[];
}): ActivitySnapshot {
  return ActivitySnapshotSchema.parse({
    activityId: input.activityId,
    title: `Integration ${input.activityId}`,
    engineId: input.engineId,
    status: "active",
    startsAt: "2025-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { themePrimary: "#e11d48" },
    rules: {
      maxPlaysPerDay: 5,
      ...(input.minScoreToDraw !== undefined
        ? { minScoreToDraw: input.minScoreToDraw }
        : {}),
      rulesText: ["Docker PG+Redis integration test"],
    },
    share: input.share ?? {
      title: "Test",
      description: "Test",
      imageUrl: "/assets/test.png",
    },
    prizes: input.prizes,
    engineParams: input.engineParams ?? {},
  });
}

async function cleanupTestData(
  activityIds: readonly string[],
  keyPrefix: string,
): Promise<void> {
  const pool = new Pool({ connectionString: DATABASE_URL });
  const redis = new Redis(REDIS_URL);
  try {
    if (activityIds.length > 0) {
      const tables = [
        "activity_events",
        "draw_idempotency",
        "prize_records",
        "chance_ledger",
        "leaderboard_scores",
        "play_sessions",
        "prize_inventory",
        "activities",
      ];
      for (const table of tables) {
        const reg = await pool.query<{ exists: string | null }>(
          "SELECT to_regclass($1) AS exists",
          [`public.${table}`],
        );
        if (!reg.rows[0]?.exists) {
          continue;
        }
        await pool.query(
          `DELETE FROM ${table} WHERE activity_id = ANY($1::varchar[])`,
          [activityIds],
        );
      }
    }
    const keys = await redis.keys(`${keyPrefix}:*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } finally {
    await Promise.allSettled([redis.quit(), pool.end()]);
  }
}

const dockerReady = await probeDockerDb();

if (REQUIRE_DOCKER_DB && !dockerReady) {
  throw new Error(
    `REQUIRE_DOCKER_DB=1 but PostgreSQL (${DATABASE_URL}) or Redis (${REDIS_URL}) is unreachable. Run 'docker compose up -d' first.`,
  );
}

describe("PostgresRedisGameStore activity upsert SQL", () => {
  it("updates engine_id on conflict so consolidated activities migrate off deleted engine packages", () => {
    expect(ACTIVITY_UPSERT_SQL).toContain("ON CONFLICT (activity_id) DO UPDATE SET");
    expect(ACTIVITY_UPSERT_SQL).toMatch(/engine_id\s*=\s*EXCLUDED\.engine_id/);
    expect(ACTIVITY_UPSERT_SQL).toMatch(/engine_params\s*=\s*EXCLUDED\.engine_params/);
  });
});

describe.skipIf(!dockerReady)("PostgresRedisGameStore live Docker integration", () => {
  const runId = randomBytes(4).toString("hex");
  const keyPrefix = `h5g_test_${runId}`;
  const wheelId = `act-pg-wheel-${runId}`;
  const catchId = `act-pg-catch-${runId}`;
  const stressId = `act-pg-stress-${runId}`;
  const tzId = `act-pg-tz-${runId}`;
  const crashId = `act-pg-crash-${runId}`;
  const stormId = `act-pg-storm-${runId}`;
  const syncId = `act-pg-sync-${runId}`;
  const adminCrudId = `act-pg-admin-crud-${runId}`;
  const adminFunnelId = `act-pg-admin-funnel-${runId}`;
  const allActivityIds = [
    wheelId,
    catchId,
    stressId,
    tzId,
    crashId,
    stormId,
    syncId,
    adminCrudId,
    adminFunnelId,
  ];

  beforeAll(async () => {
    await cleanupTestData(allActivityIds, keyPrefix);
  });

  afterAll(async () => {
    await cleanupTestData(allActivityIds, keyPrefix);
  });

  it("persists wins and decremented stock across store restarts, supports idempotent replay, lead capture, and atomic redeem verification", async () => {
    const wheelActivity = makeTestActivity({
      activityId: wheelId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "p-code",
          kind: "redeem_code",
          name: "咖啡券",
          imageUrl: "/assets/coffee.png",
          weight: 50,
          totalStock: 2,
          instructions: "门店出示核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "p-lead",
          kind: "lead_capture",
          name: "定制礼盒",
          imageUrl: "/assets/box.png",
          weight: 50,
          totalStock: 2,
          requiredFields: ["name", "phone"],
        },
      ],
    });

    // Deterministic RNG: first draw hits p-code (0.1), second hits p-lead (0.8)
    let drawCall = 0;
    const store1 = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [wheelActivity],
      rng: () => {
        drawCall += 1;
        return drawCall === 1 ? 0.1 : 0.8;
      },
    });
    await store1.initialize();

    const app1 = await createApiServer({ store: store1, ownStore: true });
    const headers = {
      "x-participant-id": `u_persist_${runId}`,
      "x-participant-name": encodeURIComponent("测试用户"),
      "x-host-env": "wechat",
    };

    const healthRes = await app1.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().driver).toBe("postgres-redis");

    // Draw #1 -> redeem_code
    const sess1Res = await app1.inject({
      method: "POST",
      url: `/api/activities/${wheelId}/sessions`,
      headers,
      payload: {},
    });
    expect(sess1Res.statusCode).toBe(200);
    const sess1 = CreateSessionResponseSchema.parse(sess1Res.json());

    const idemp1 = `idemp_code_${runId}`;
    const draw1Res = await app1.inject({
      method: "POST",
      url: `/api/activities/${wheelId}/draws`,
      headers,
      payload: {
        idempotencyKey: idemp1,
        sessionId: sess1.sessionId,
        playToken: sess1.playToken,
      },
    });
    expect(draw1Res.statusCode).toBe(200);
    const draw1 = DrawResponseSchema.parse(draw1Res.json());
    expect(draw1.replayed).toBe(false);
    expect(draw1.outcome.kind).toBe("win");
    if (draw1.outcome.kind !== "win" || draw1.outcome.record.status !== "issued") {
      throw new Error("Expected issued redeem_code win");
    }
    const issuedCode = draw1.outcome.record.redeemCode;

    // Replay same key -> must return replayed:true with exact same code, no extra stock decrement
    const replayRes = await app1.inject({
      method: "POST",
      url: `/api/activities/${wheelId}/draws`,
      headers,
      payload: {
        idempotencyKey: idemp1,
        sessionId: sess1.sessionId,
        playToken: sess1.playToken,
      },
    });
    expect(replayRes.statusCode).toBe(200);
    const replay = DrawResponseSchema.parse(replayRes.json());
    expect(replay.replayed).toBe(true);
    expect(replay.drawId).toBe(draw1.drawId);

    // Different key on same session -> 409 conflict
    const conflictRes = await app1.inject({
      method: "POST",
      url: `/api/activities/${wheelId}/draws`,
      headers,
      payload: {
        idempotencyKey: `idemp_conflict_${runId}`,
        sessionId: sess1.sessionId,
        playToken: sess1.playToken,
      },
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(ApiErrorSchema.parse(conflictRes.json()).code).toBe(
      "IDEMPOTENCY_CONFLICT",
    );

    // Draw #2 -> lead_capture
    const sess2 = CreateSessionResponseSchema.parse(
      (
        await app1.inject({
          method: "POST",
          url: `/api/activities/${wheelId}/sessions`,
          headers,
          payload: {},
        })
      ).json(),
    );
    const draw2 = DrawResponseSchema.parse(
      (
        await app1.inject({
          method: "POST",
          url: `/api/activities/${wheelId}/draws`,
          headers,
          payload: {
            idempotencyKey: `idemp_lead_${runId}`,
            sessionId: sess2.sessionId,
            playToken: sess2.playToken,
          },
        })
      ).json(),
    );
    expect(draw2.outcome.kind).toBe("win");
    if (
      draw2.outcome.kind !== "win" ||
      draw2.outcome.record.status !== "pending_lead"
    ) {
      throw new Error("Expected pending_lead win");
    }
    const leadRecordId = draw2.outcome.record.recordId;

    // Close app1 + store1 completely to simulate server restart
    await app1.close();

    // Boot fresh store2 + app2 against the same Postgres & Redis
    const store2 = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [wheelActivity],
    });
    await store2.initialize();
    const adminKey = `pg-admin-secret-${runId}`;
    const app2 = await createApiServer({
      store: store2,
      ownStore: true,
      adminApiKey: adminKey,
    });

    try {
      // Stock must still be decremented (1 each), NOT reset back to 2
      const initAfter = ActivityInitResponseSchema.parse(
        (
          await app2.inject({
            method: "GET",
            url: `/api/activities/${wheelId}/init`,
            headers,
          })
        ).json(),
      );
      const stockMap = new Map<string, number | null>(
        initAfter.prizeInventory.map((item) => [item.prizeId, item.remainingStock]),
      );
      expect(stockMap.get("p-code")).toBe(1);
      expect(stockMap.get("p-lead")).toBe(1);
      expect(initAfter.quota.remainingPlaysToday).toBe(3);

      // Lead validation failure then valid submission
      const badLeadRes = await app2.inject({
        method: "POST",
        url: `/api/prizes/${leadRecordId}/lead`,
        headers,
        payload: { lead: { name: "张三" } },
      });
      expect(badLeadRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(badLeadRes.json()).code).toBe(
        "LEAD_VALIDATION_FAILED",
      );

      const okLeadRes = await app2.inject({
        method: "POST",
        url: `/api/prizes/${leadRecordId}/lead`,
        headers,
        payload: { lead: { name: "张三", phone: "13800138000" } },
      });
      expect(okLeadRes.statusCode).toBe(200);
      expect(SubmitLeadResponseSchema.parse(okLeadRes.json()).record.status).toBe(
        "lead_submitted",
      );

      // Unauthenticated redeem verification is blocked with 401 before touching DB
      const unauthVerify = await app2.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        payload: { code: issuedCode, operatorId: "intruder" },
      });
      expect(unauthVerify.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(unauthVerify.json()).code).toBe("UNAUTHORIZED");

      // Redeem verification once succeeds with valid admin key, twice conflicts with 409
      const verify1 = await app2.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": adminKey },
        payload: { code: issuedCode, operatorId: "op_docker" },
      });
      expect(verify1.statusCode).toBe(200);
      expect(VerifyRedeemResponseSchema.parse(verify1.json()).record.status).toBe(
        "redeemed",
      );

      const verify2 = await app2.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": adminKey },
        payload: { code: issuedCode, operatorId: "op_docker" },
      });
      expect(verify2.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(verify2.json()).code).toBe(
        "REDEEM_CODE_ALREADY_REDEEMED",
      );

      // My prizes reflects both updated statuses
      const myPrizes = MyPrizesResponseSchema.parse(
        (
          await app2.inject({
            method: "GET",
            url: `/api/activities/${wheelId}/my-prizes`,
            headers,
          })
        ).json(),
      );
      expect(myPrizes.records).toHaveLength(2);
    } finally {
      await app2.close();
    }
  }, 30_000);

  it("enforces anti-cheat, score threshold, and leaderboard ranking in Postgres", async () => {
    const catchActivity = makeTestActivity({
      activityId: catchId,
      engineId: "falling-catch",
      minScoreToDraw: 80,
      prizes: [
        {
          prizeId: "p-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 100,
        },
      ],
    });

    let currentNowMs = Date.parse("2026-06-01T12:00:00+08:00");
    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [catchActivity],
      now: () => currentNowMs,
    });
    await store.initialize();
    const app = await createApiServer({ store, ownStore: true });

    try {
      const headers = {
        "x-participant-id": `u_catch_${runId}`,
        "x-participant-name": encodeURIComponent("接物达人"),
        "x-host-env": "douyin",
      };

      const sess1 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${catchId}/sessions`,
            headers,
            payload: {},
          })
        ).json(),
      );

      // Anti-cheat rejects forged client duration when server elapsed time is only 100ms
      currentNowMs += 100;
      const forgedElapsedRes = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: { playToken: sess1.playToken, score: 120, durationMs: 5000 },
      });
      expect(forgedElapsedRes.statusCode).toBe(400);

      // Advance server clock to 5s
      currentNowMs += 4900;

      // Anti-cheat rejects impossibly fast score
      const cheatRes = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: { playToken: sess1.playToken, score: 120, durationMs: 200 },
      });
      expect(cheatRes.statusCode).toBe(400);

      // Low score finishes but blocks draw
      const lowRes = FinishSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/sessions/${sess1.sessionId}/finish`,
            headers,
            payload: { playToken: sess1.playToken, score: 40, durationMs: 5000 },
          })
        ).json(),
      );
      expect(lowRes.eligibleForDraw).toBe(false);

      const blockedDraw = await app.inject({
        method: "POST",
        url: `/api/activities/${catchId}/draws`,
        headers,
        payload: {
          idempotencyKey: `idemp_low_${runId}`,
          sessionId: sess1.sessionId,
          playToken: sess1.playToken,
        },
      });
      expect(blockedDraw.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(blockedDraw.json()).code).toBe(
        "SCORE_THRESHOLD_NOT_MET",
      );

      // Passing score updates leaderboard and unlocks draw
      const sess2 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${catchId}/sessions`,
            headers,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 12_000;
      const passRes = FinishSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/sessions/${sess2.sessionId}/finish`,
            headers,
            payload: { playToken: sess2.playToken, score: 150, durationMs: 12000 },
          })
        ).json(),
      );
      expect(passRes.eligibleForDraw).toBe(true);
      expect(passRes.bestScore).toBe(150);
      expect(passRes.rank).toBe(1);

      const board = LeaderboardResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: `/api/activities/${catchId}/leaderboard`,
            headers,
          })
        ).json(),
      );
      expect(board.entries[0]?.score).toBe(150);
      expect(board.self?.rank).toBe(1);
    } finally {
      await app.close();
    }
  }, 30_000);

  it("handles 100 concurrent participants competing for 10 stock with zero oversell in both Redis and Postgres", async () => {
    const stressActivity = makeTestActivity({
      activityId: stressId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "stress-code",
          kind: "redeem_code",
          name: "限量兑换码",
          imageUrl: "/assets/code.png",
          weight: 60,
          totalStock: 6,
          instructions: "限量测试",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "stress-lead",
          kind: "lead_capture",
          name: "限量礼盒",
          imageUrl: "/assets/lead.png",
          weight: 40,
          totalStock: 4,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "stress-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 1,
        },
      ],
    });

    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [stressActivity],
    });
    await store.initialize();
    const app = await createApiServer({ store, ownStore: true });

    const verifyPool = new Pool({ connectionString: DATABASE_URL });
    const verifyRedis = new Redis(REDIS_URL);

    try {
      const results = await Promise.all(
        Array.from({ length: 100 }, async (_, idx) => {
          const headers = {
            "x-participant-id": `u_stress_${runId}_${idx}`,
            "x-participant-name": encodeURIComponent(`并发用户${idx}`),
            "x-host-env": "company_app",
          };
          const sessRes = await app.inject({
            method: "POST",
            url: `/api/activities/${stressId}/sessions`,
            headers,
            payload: {},
          });
          expect(sessRes.statusCode).toBe(200);
          const sess = CreateSessionResponseSchema.parse(sessRes.json());

          const drawRes = await app.inject({
            method: "POST",
            url: `/api/activities/${stressId}/draws`,
            headers,
            payload: {
              idempotencyKey: `idemp_stress_${runId}_${idx}`,
              sessionId: sess.sessionId,
              playToken: sess.playToken,
            },
          });
          expect(drawRes.statusCode).toBe(200);
          return DrawResponseSchema.parse(drawRes.json());
        }),
      );

      const wins = results.filter((item) => item.outcome.kind === "win");
      const codeWins = wins.filter(
        (item) =>
          item.outcome.kind === "win" && item.outcome.record.kind === "redeem_code",
      );
      const leadWins = wins.filter(
        (item) =>
          item.outcome.kind === "win" && item.outcome.record.kind === "lead_capture",
      );
      const uniqueCodes = new Set(
        codeWins.map((item) =>
          item.outcome.kind === "win" && item.outcome.record.status === "issued"
            ? item.outcome.record.redeemCode
            : "",
        ),
      );

      expect(wins).toHaveLength(10);
      expect(codeWins).toHaveLength(6);
      expect(leadWins).toHaveLength(4);
      expect(uniqueCodes.size).toBe(6);

      // Verify zero oversell directly in PostgreSQL
      const pgInv = await verifyPool.query(
        `SELECT prize_id, remaining_stock FROM prize_inventory WHERE activity_id = $1`,
        [stressId],
      );
      for (const row of pgInv.rows) {
        expect(Number(row.remaining_stock)).toBe(0);
      }

      // Verify zero oversell directly in Redis stock hash
      const redisStock = await verifyRedis.hgetall(`${keyPrefix}:stock:${stressId}`);
      expect(Number(redisStock["stress-code"])).toBe(0);
      expect(Number(redisStock["stress-lead"])).toBe(0);
    } finally {
      await Promise.allSettled([verifyRedis.quit(), verifyPool.end(), app.close()]);
    }
  }, 30000);

  it("resets daily quota at Asia/Shanghai midnight in Postgres chance_ledger and not at UTC midnight", async () => {
    const tzActivity = makeTestActivity({
      activityId: tzId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "tz-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 100,
        },
      ],
    });

    let currentNowMs = Date.parse("2026-06-01T23:55:00+08:00");
    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [tzActivity],
      now: () => currentNowMs,
    });
    await store.initialize();
    const app = await createApiServer({ store, ownStore: true });

    try {
      const headers = {
        "x-participant-id": `u_tz_${runId}`,
        "x-participant-name": encodeURIComponent("时区测试用户"),
        "x-host-env": "wechat",
      };

      for (let i = 0; i < 5; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: `/api/activities/${tzId}/sessions`,
          headers,
          payload: {},
        });
        expect(res.statusCode).toBe(200);
      }

      const exhausted = await app.inject({
        method: "POST",
        url: `/api/activities/${tzId}/sessions`,
        headers,
        payload: {},
      });
      expect(exhausted.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(exhausted.json()).code).toBe("NO_PLAYS_LEFT");

      // Advance past Beijing midnight (still 2026-06-01 UTC)
      currentNowMs = Date.parse("2026-06-02T00:05:00+08:00");
      const nextDaySessionRes = await app.inject({
        method: "POST",
        url: `/api/activities/${tzId}/sessions`,
        headers,
        payload: {},
      });
      expect(nextDaySessionRes.statusCode).toBe(200);
      expect(
        CreateSessionResponseSchema.parse(nextDaySessionRes.json())
          .remainingPlaysToday,
      ).toBe(4);

      // Advance past UTC midnight (08:05 +08:00) -> still 4 remaining, not reset to 5
      currentNowMs = Date.parse("2026-06-02T08:05:00+08:00");
      const initAfterUtcMidnight = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: `/api/activities/${tzId}/init`,
            headers,
          })
        ).json(),
      );
      expect(initAfterUtcMidnight.quota.remainingPlaysToday).toBe(4);
      expect(initAfterUtcMidnight.quota.totalPlaysUsed).toBe(6);
    } finally {
      await app.close();
    }
  }, 20_000);

  it("recovers cleanly when a prior worker crashes after Redis Lua eval before PostgreSQL commit", async () => {
    const crashActivity = makeTestActivity({
      activityId: crashId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "crash-code",
          kind: "redeem_code",
          name: "崩溃恢复咖啡券",
          imageUrl: "/assets/coffee.png",
          weight: 100,
          totalStock: 1,
          instructions: "核销测试",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
    });

    const fixedNowMs = Date.parse("2026-06-02T12:00:00+08:00");
    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [crashActivity],
      now: () => fixedNowMs,
    });
    await store.initialize();
    const app = await createApiServer({ store, ownStore: true });

    const verifyPool = new Pool({ connectionString: DATABASE_URL });
    const verifyRedis = new Redis(REDIS_URL);

    try {
      const participantId = `u_crash_${runId}`;
      const headers = {
        "x-participant-id": participantId,
        "x-participant-name": encodeURIComponent("崩溃恢复测试"),
        "x-host-env": "wechat",
      };

      const sess = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${crashId}/sessions`,
            headers,
            payload: {},
          })
        ).json(),
      );

      // Simulate ProcessCrashAfterLua: execute draw_atomic.lua directly in Redis,
      // leaving Redis stock=0 and idemp/sess_drawn written while PG has NOT committed.
      const luaScript = await readFile(
        new URL("../db/draw_atomic.lua", import.meta.url),
        "utf8",
      );
      const idempotencyKey = `idemp_crash_${runId}`;
      const crashedDrawId = `draw_crashed_${runId}`;
      const luaRaw = await verifyRedis.eval(
        luaScript,
        4,
        `${keyPrefix}:idemp:${crashId}:${participantId}:${idempotencyKey}`,
        `${keyPrefix}:sess_drawn:${sess.sessionId}`,
        `${keyPrefix}:quota:${crashId}:${participantId}:2026-06-02`,
        `${keyPrefix}:stock:${crashId}`,
        sess.sessionId,
        idempotencyKey,
        crashedDrawId,
        "5",
        "0",
        "0.1",
        "604800",
        "172800",
        JSON.stringify([
          { prizeId: "crash-code", kind: "redeem_code", weight: 100 },
        ]),
      );
      expect(typeof luaRaw === "string" && JSON.parse(luaRaw).status === "OK").toBe(true);
      expect(Number(await verifyRedis.hget(`${keyPrefix}:stock:${crashId}`, "crash-code"))).toBe(0);

      // Client retries with the exact same sessionId + playToken + idempotencyKey
      const retryRes = await app.inject({
        method: "POST",
        url: `/api/activities/${crashId}/draws`,
        headers,
        payload: {
          idempotencyKey,
          sessionId: sess.sessionId,
          playToken: sess.playToken,
        },
      });
      expect(retryRes.statusCode).toBe(200);
      const recovered = DrawResponseSchema.parse(retryRes.json());
      expect(recovered.drawId).toBe(crashedDrawId);
      expect(recovered.replayed).toBe(false);
      expect(recovered.outcome.kind).toBe("win");
      if (recovered.outcome.kind !== "win" || recovered.outcome.record.status !== "issued") {
        throw new Error("Expected recovered issued redeem_code win");
      }

      // Both Postgres and Redis must agree on stock=0, and prize_records must hold the code
      const pgInv = await verifyPool.query(
        `SELECT remaining_stock FROM prize_inventory WHERE activity_id = $1 AND prize_id = 'crash-code'`,
        [crashId],
      );
      expect(Number(pgInv.rows[0]?.remaining_stock)).toBe(0);
      expect(Number(await verifyRedis.hget(`${keyPrefix}:stock:${crashId}`, "crash-code"))).toBe(0);

      // Subsequent replay returns replayed: true with exact same code
      const replayRes = await app.inject({
        method: "POST",
        url: `/api/activities/${crashId}/draws`,
        headers,
        payload: {
          idempotencyKey,
          sessionId: sess.sessionId,
          playToken: sess.playToken,
        },
      });
      expect(replayRes.statusCode).toBe(200);
      const replayed = DrawResponseSchema.parse(replayRes.json());
      expect(replayed.replayed).toBe(true);
      expect(replayed.drawId).toBe(crashedDrawId);
      expect(replayed.outcome).toEqual(recovered.outcome);

      // Replay with forged playToken MUST be rejected with 401 instead of leaking cached outcome
      const forgedRes = await app.inject({
        method: "POST",
        url: `/api/activities/${crashId}/draws`,
        headers,
        payload: {
          idempotencyKey,
          sessionId: sess.sessionId,
          playToken: "pt_forged_invalid_token_99999",
        },
      });
      expect(forgedRes.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(forgedRes.json()).code).toBe("INVALID_PLAY_TOKEN");
    } finally {
      await Promise.allSettled([verifyRedis.quit(), verifyPool.end(), app.close()]);
    }
  }, 20_000);

  it("converges safely under 10 concurrent retries with the same idempotencyKey without 409 or double stock decrement", async () => {
    const stormActivity = makeTestActivity({
      activityId: stormId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "storm-code",
          kind: "redeem_code",
          name: "重试风暴礼券",
          imageUrl: "/assets/coffee.png",
          weight: 100,
          totalStock: 2,
          instructions: "核销测试",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
    });

    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [stormActivity],
    });
    await store.initialize();
    const app = await createApiServer({ store, ownStore: true });

    const verifyPool = new Pool({ connectionString: DATABASE_URL });
    const verifyRedis = new Redis(REDIS_URL);

    try {
      const headers = {
        "x-participant-id": `u_storm_${runId}`,
        "x-participant-name": encodeURIComponent("并发重试玩家"),
        "x-host-env": "wechat",
      };

      const sess = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${stormId}/sessions`,
            headers,
            payload: {},
          })
        ).json(),
      );

      const sharedKey = `idemp_storm_${runId}`;
      const replies = await Promise.all(
        Array.from({ length: 10 }, async () => {
          const res = await app.inject({
            method: "POST",
            url: `/api/activities/${stormId}/draws`,
            headers,
            payload: {
              idempotencyKey: sharedKey,
              sessionId: sess.sessionId,
              playToken: sess.playToken,
            },
          });
          expect(res.statusCode).toBe(200);
          return DrawResponseSchema.parse(res.json());
        }),
      );

      const drawIds = new Set(replies.map((r) => r.drawId));
      expect(drawIds.size).toBe(1);
      const freshCount = replies.filter((r) => !r.replayed).length;
      expect(freshCount).toBe(1);

      const codes = new Set(
        replies.map((r) =>
          r.outcome.kind === "win" && r.outcome.record.status === "issued"
            ? r.outcome.record.redeemCode
            : "",
        ),
      );
      expect(codes.size).toBe(1);
      expect([...codes][0]).toMatch(/^CF-/);

      const pgInv = await verifyPool.query(
        `SELECT remaining_stock FROM prize_inventory WHERE activity_id = $1 AND prize_id = 'storm-code'`,
        [stormId],
      );
      expect(Number(pgInv.rows[0]?.remaining_stock)).toBe(1);
      expect(Number(await verifyRedis.hget(`${keyPrefix}:stock:${stormId}`, "storm-code"))).toBe(1);
    } finally {
      await Promise.allSettled([verifyRedis.quit(), verifyPool.end(), app.close()]);
    }
  }, 20_000);

  it("enforces atomic Redis Lua rate limits under concurrent bursts and recovers after TTL", async () => {
    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
    });
    await store.initialize();
    const rateLimiter = new RedisRateLimiter({
      redis: store.getRedisClient(),
      keyPrefix: store.getKeyPrefix(),
    });
    const app = await createApiServer({
      store,
      ownStore: true,
      rateLimiter,
      rateLimits: {
        guestAuthByIp: { max: 3, windowMs: 1200 },
      },
    });

    try {
      const burst = await Promise.all(
        Array.from({ length: 6 }, () =>
          app.inject({
            method: "POST",
            url: "/api/auth/guest",
            payload: {},
          }),
        ),
      );
      const okCount = burst.filter((r) => r.statusCode === 200).length;
      const limitedCount = burst.filter((r) => r.statusCode === 429).length;
      expect(okCount).toBe(3);
      expect(limitedCount).toBe(3);

      const limitedReply = burst.find((r) => r.statusCode === 429);
      expect(limitedReply).toBeDefined();
      if (limitedReply) {
        expect(ApiErrorSchema.parse(limitedReply.json()).code).toBe(
          "RATE_LIMITED",
        );
        expect(Number(limitedReply.headers["retry-after"])).toBeGreaterThanOrEqual(
          1,
        );
      }

      // Wait for Redis PEXPIRE window to elapse, then confirm recovery
      await new Promise((resolve) => setTimeout(resolve, 1350));
      const recovered = await app.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: {},
      });
      expect(recovered.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  }, 15_000);

  it("refreshes engine_id, engine_params, prizes_config, and share_config on re-initialize without resetting decremented remaining_stock", async () => {
    const v1Activity = makeTestActivity({
      activityId: syncId,
      engineId: "candy-jar",
      share: {
        title: "Old Share",
        description: "Old desc",
        imageUrl: "data:image/svg+xml;utf8,%3Csvg%3E%3C%2Fsvg%3E",
      },
      prizes: [
        {
          prizeId: "p-sync-1",
          kind: "redeem_code",
          name: "咖啡券",
          imageUrl: "data:image/svg+xml;utf8,%3Csvg%3E%3C%2Fsvg%3E",
          weight: 100,
          totalStock: 10,
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
    });

    const store1 = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [v1Activity],
    });
    await store1.initialize();

    const pool = new Pool({ connectionString: DATABASE_URL });
    try {
      await pool.query(
        `UPDATE prize_inventory SET remaining_stock = 3 WHERE activity_id = $1 AND prize_id = 'p-sync-1'`,
        [syncId],
      );
      await store1.close();

      const v2Activity = makeTestActivity({
        activityId: syncId,
        engineId: "prop-tap-lottery",
        engineParams: { animPreset: "shake" },
        share: {
          title: "New Share",
          description: "Updated cover",
          imageUrl: "/assets/saas/cover-spring-wheel.jpg",
        },
        prizes: [
          {
            prizeId: "p-sync-1",
            kind: "redeem_code",
            name: "咖啡券",
            imageUrl: "/assets/nano-banana/prize-coffee.jpg",
            weight: 100,
            totalStock: 10,
            instructions: "到店核销",
            expiresAt: "2028-12-31T23:59:59+08:00",
          },
        ],
      });

      const store2 = new PostgresRedisGameStore({
        databaseUrl: DATABASE_URL,
        redisUrl: REDIS_URL,
        keyPrefix,
        activities: [v2Activity],
      });
      await store2.initialize();

      const app2 = await createApiServer({ store: store2, ownStore: true });
      try {
        const initRes = await app2.inject({
          method: "GET",
          url: `/api/activities/${syncId}/init`,
          headers: {
            "x-participant-id": `u_sync_${runId}`,
            "x-participant-name": encodeURIComponent("同步测试"),
            "x-host-env": "browser",
          },
        });
        expect(initRes.statusCode).toBe(200);
        const init = ActivityInitResponseSchema.parse(initRes.json());
        expect(init.activity.engineId).toBe("prop-tap-lottery");
        expect(init.activity.engineParams).toEqual({ animPreset: "shake" });
        expect(init.activity.share.imageUrl).toBe(
          "/assets/saas/cover-spring-wheel.jpg",
        );
        expect(init.activity.prizes[0]?.imageUrl).toBe(
          "/assets/nano-banana/prize-coffee.jpg",
        );
        expect(
          init.prizeInventory.find((i) => i.prizeId === "p-sync-1")
            ?.remainingStock,
        ).toBe(3);
      } finally {
        await app2.close();
      }
    } finally {
      await pool.end();
    }
  });

  it("supports admin activity CRUD in PostgreSQL+Redis with stock clamping after wins, removed-prize cleanup, and atomic Redis sync", async () => {
    const adminKey = `pg-crud-admin-${runId}`;
    const adminHeaders = { "x-admin-key": adminKey };
    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [],
      // Always pick first stocked prize
      rng: () => 0.01,
    });
    await store.initialize();
    const app = await createApiServer({
      store,
      ownStore: true,
      adminApiKey: adminKey,
    });

    const verifyPool = new Pool({ connectionString: DATABASE_URL });
    const verifyRedis = new Redis(REDIS_URL);

    const initialActivity = makeTestActivity({
      activityId: adminCrudId,
      engineId: "wheel-lottery",
      prizes: [
        {
          prizeId: "pg-crud-a",
          kind: "redeem_code",
          name: "PG咖啡券",
          imageUrl: "/assets/coffee.png",
          weight: 70,
          totalStock: 5,
          instructions: "门店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "pg-crud-b",
          kind: "lead_capture",
          name: "PG礼盒",
          imageUrl: "/assets/box.png",
          weight: 20,
          totalStock: 3,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "pg-crud-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 10,
        },
      ],
    });

    try {
      // Unauthenticated POST is blocked before touching DB
      const unauthCreate = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        payload: { activity: initialActivity },
      });
      expect(unauthCreate.statusCode).toBe(401);

      // Create activity -> persisted in PG & synced to Redis
      const createRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: { activity: initialActivity },
      });
      expect(createRes.statusCode).toBe(200);
      expect(AdminActivityResponseSchema.parse(createRes.json()).created).toBe(
        true,
      );

      // Duplicate POST -> 409 CONFLICT
      const dupRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: { activity: initialActivity },
      });
      expect(dupRes.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(dupRes.json()).code).toBe("CONFLICT");

      const stockKey = `${keyPrefix}:stock:${adminCrudId}`;
      expect(await verifyRedis.hgetall(stockKey)).toEqual({
        "pg-crud-a": "5",
        "pg-crud-b": "3",
      });

      // Win pg-crud-a twice (5 -> 3)
      const playerHeaders = {
        "x-participant-id": `u_pg_crud_${runId}`,
        "x-participant-name": encodeURIComponent("PG管理测试"),
        "x-host-env": "wechat",
      };
      for (let i = 1; i <= 2; i += 1) {
        const s = CreateSessionResponseSchema.parse(
          (
            await app.inject({
              method: "POST",
              url: `/api/activities/${adminCrudId}/sessions`,
              headers: playerHeaders,
              payload: {},
            })
          ).json(),
        );
        const d = DrawResponseSchema.parse(
          (
            await app.inject({
              method: "POST",
              url: `/api/activities/${adminCrudId}/draws`,
              headers: playerHeaders,
              payload: {
                idempotencyKey: `pg-crud-win-${runId}-${i}`,
                sessionId: s.sessionId,
                playToken: s.playToken,
              },
            })
          ).json(),
        );
        expect(d.outcome.kind).toBe("win");
      }

      // PUT update: edit title, status/startsAt/endsAt, raise pg-crud-a 5 -> 7, drop pg-crud-b, add pg-crud-c (4)
      const editedActivity = ActivitySnapshotSchema.parse({
        ...initialActivity,
        title: "PG已更新标题",
        startsAt: "2025-06-01T00:00:00+08:00",
        endsAt: "2029-06-01T00:00:00+08:00",
        prizes: [
          {
            ...initialActivity.prizes[0],
            totalStock: 7,
          },
          {
            prizeId: "pg-crud-c",
            kind: "redeem_code",
            name: "PG新增券",
            imageUrl: "/assets/c.png",
            weight: 25,
            totalStock: 4,
            instructions: "核销",
            expiresAt: "2029-06-01T00:00:00+08:00",
          },
          initialActivity.prizes[2],
        ],
      });

      const putRes1 = await app.inject({
        method: "PUT",
        url: `/api/admin/activities/${adminCrudId}`,
        headers: adminHeaders,
        payload: { activity: editedActivity },
      });
      expect(putRes1.statusCode).toBe(200);
      expect(AdminActivityResponseSchema.parse(putRes1.json()).created).toBe(
        false,
      );

      // Verify PG & Redis agree: pg-crud-a = 7 - 2 = 5, pg-crud-b removed, pg-crud-c = 4
      const getAdmin1 = AdminGetActivityResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: `/api/admin/activities/${adminCrudId}`,
            headers: adminHeaders,
          })
        ).json(),
      );
      expect(getAdmin1.activity.title).toBe("PG已更新标题");
      expect(Date.parse(getAdmin1.activity.endsAt)).toBe(
        Date.parse("2029-06-01T00:00:00+08:00"),
      );
      expect(getAdmin1.prizeInventory).toEqual([
        { prizeId: "pg-crud-a", remainingStock: 5 },
        { prizeId: "pg-crud-c", remainingStock: 4 },
        { prizeId: "pg-crud-miss", remainingStock: null },
      ]);
      expect(await verifyRedis.hgetall(stockKey)).toEqual({
        "pg-crud-a": "5",
        "pg-crud-c": "4",
      });

      // Lower pg-crud-a totalStock below already-won 2 (to 1) and set status to paused
      const clampedActivity = ActivitySnapshotSchema.parse({
        ...editedActivity,
        status: "paused",
        prizes: [
          {
            ...initialActivity.prizes[0],
            totalStock: 1,
          },
          editedActivity.prizes[1],
          editedActivity.prizes[2],
        ],
      });
      const putRes2 = await app.inject({
        method: "PUT",
        url: `/api/admin/activities/${adminCrudId}`,
        headers: adminHeaders,
        payload: { activity: clampedActivity },
      });
      expect(putRes2.statusCode).toBe(200);

      const pgInvRes = await verifyPool.query(
        `SELECT prize_id, total_stock, remaining_stock
         FROM prize_inventory
         WHERE activity_id = $1
         ORDER BY prize_id ASC`,
        [adminCrudId],
      );
      expect(
        pgInvRes.rows.map((r) => ({
          prizeId: String(r.prize_id),
          totalStock: Number(r.total_stock),
          remainingStock: Number(r.remaining_stock),
        })),
      ).toEqual([
        { prizeId: "pg-crud-a", totalStock: 1, remainingStock: 0 },
        { prizeId: "pg-crud-c", totalStock: 4, remainingStock: 4 },
      ]);
      expect(await verifyRedis.hgetall(stockKey)).toEqual({
        "pg-crud-a": "0",
        "pg-crud-c": "4",
      });

      // Paused status persisted in PG blocks C-end sessions
      const pausedSess = await app.inject({
        method: "POST",
        url: `/api/activities/${adminCrudId}/sessions`,
        headers: playerHeaders,
        payload: {},
      });
      expect(pausedSess.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(pausedSess.json()).code).toBe(
        "ACTIVITY_INACTIVE",
      );

      // Ghost-stock self-heal: re-activate activity with pg-crud-a at PG stock 0,
      // inject stale ghost stock "5" into Redis, draw -> settles as miss and self-heals Redis to "0"
      const activeZeroStock = ActivitySnapshotSchema.parse({
        ...clampedActivity,
        status: "active",
        prizes: [
          {
            ...initialActivity.prizes[0],
            totalStock: 1,
            weight: 100,
          },
        ],
      });
      const reactivateRes = await app.inject({
        method: "PUT",
        url: `/api/admin/activities/${adminCrudId}`,
        headers: adminHeaders,
        payload: { activity: activeZeroStock },
      });
      expect(reactivateRes.statusCode).toBe(200);
      expect(await verifyRedis.hget(stockKey, "pg-crud-a")).toBe("0");

      // Inject ghost stock in Redis while PG remains 0
      await verifyRedis.hset(stockKey, "pg-crud-a", "5");
      const ghostSess = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminCrudId}/sessions`,
            headers: playerHeaders,
            payload: {},
          })
        ).json(),
      );
      const ghostDraw = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminCrudId}/draws`,
            headers: playerHeaders,
            payload: {
              idempotencyKey: `pg-ghost-heal-${runId}`,
              sessionId: ghostSess.sessionId,
              playToken: ghostSess.playToken,
            },
          })
        ).json(),
      );
      expect(ghostDraw.outcome.kind).toBe("miss");
      expect(await verifyRedis.hget(stockKey, "pg-crud-a")).toBe("0");
    } finally {
      await Promise.allSettled([verifyRedis.quit(), verifyPool.end(), app.close()]);
    }
  }, 30_000);

  it("tracks activity_events and aggregates 8-step conversion funnel metrics from live PostgreSQL", async () => {
    const adminKey = `pg-funnel-admin-${runId}`;
    const adminHeaders = { "x-admin-key": adminKey };
    let currentNowMs = Date.parse("2026-06-15T10:00:00+08:00");
    let drawSeq = 0;
    const rolls = [0.1, 0.7];

    const funnelActivity = makeTestActivity({
      activityId: adminFunnelId,
      engineId: "falling-catch",
      minScoreToDraw: 100,
      prizes: [
        {
          prizeId: `pg-fn-code-${runId}`,
          kind: "redeem_code",
          name: "PG核销券",
          imageUrl: "/assets/coffee.png",
          weight: 50,
          totalStock: 8,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: `pg-fn-lead-${runId}`,
          kind: "lead_capture",
          name: "PG留资礼盒",
          imageUrl: "/assets/box.png",
          weight: 50,
          totalStock: 6,
          requiredFields: ["name", "phone"],
        },
      ],
    });

    const store = new PostgresRedisGameStore({
      databaseUrl: DATABASE_URL,
      redisUrl: REDIS_URL,
      keyPrefix,
      activities: [funnelActivity],
      now: () => currentNowMs,
      rng: () => {
        const val = rolls[drawSeq] ?? 0.1;
        drawSeq += 1;
        return val;
      },
    });
    await store.initialize();
    const app = await createApiServer({
      store,
      ownStore: true,
      adminApiKey: adminKey,
    });

    try {
      const p1 = {
        "x-participant-id": `u_pg_fn_1_${runId}`,
        "x-participant-name": encodeURIComponent("漏斗玩家1"),
        "x-host-env": "wechat",
      };
      const p2 = {
        "x-participant-id": `u_pg_fn_2_${runId}`,
        "x-participant-name": encodeURIComponent("漏斗玩家2"),
        "x-host-env": "wechat",
      };
      const p3 = {
        "x-participant-id": `u_pg_fn_3_${runId}`,
        "x-participant-name": encodeURIComponent("漏斗玩家3"),
        "x-host-env": "douyin",
      };
      const p4 = {
        "x-participant-id": `u_pg_fn_4_${runId}`,
        "x-participant-name": encodeURIComponent("漏斗玩家4"),
        "x-host-env": "browser",
      };

      // 4 inits across 4 unique participants
      for (const hdr of [p1, p2, p3, p4]) {
        const initRes = await app.inject({
          method: "GET",
          url: `/api/activities/${adminFunnelId}/init`,
          headers: hdr,
        });
        expect(initRes.statusCode).toBe(200);
      }

      // p1: finishes with low score (not eligible)
      const s1 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminFunnelId}/sessions`,
            headers: p1,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 5000;
      await app.inject({
        method: "POST",
        url: `/api/sessions/${s1.sessionId}/finish`,
        headers: p1,
        payload: { playToken: s1.playToken, score: 40, durationMs: 5000 },
      });

      // p2: finishes eligible -> wins redeem_code -> redeems
      const s2 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminFunnelId}/sessions`,
            headers: p2,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 5000;
      await app.inject({
        method: "POST",
        url: `/api/sessions/${s2.sessionId}/finish`,
        headers: p2,
        payload: { playToken: s2.playToken, score: 140, durationMs: 5000 },
      });
      const d2 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminFunnelId}/draws`,
            headers: p2,
            payload: {
              idempotencyKey: `pg-fn-idem-2-${runId}`,
              sessionId: s2.sessionId,
              playToken: s2.playToken,
            },
          })
        ).json(),
      );
      if (d2.outcome.kind !== "win" || d2.outcome.record.status !== "issued") {
        throw new Error("Expected redeem_code win");
      }
      const verifyRes = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: adminHeaders,
        payload: { code: d2.outcome.record.redeemCode, operatorId: "pg-op" },
      });
      expect(verifyRes.statusCode).toBe(200);

      // p3: finishes eligible -> wins lead_capture -> submits lead
      const s3 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminFunnelId}/sessions`,
            headers: p3,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 5000;
      await app.inject({
        method: "POST",
        url: `/api/sessions/${s3.sessionId}/finish`,
        headers: p3,
        payload: { playToken: s3.playToken, score: 160, durationMs: 5000 },
      });
      const d3 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/activities/${adminFunnelId}/draws`,
            headers: p3,
            payload: {
              idempotencyKey: `pg-fn-idem-3-${runId}`,
              sessionId: s3.sessionId,
              playToken: s3.playToken,
            },
          })
        ).json(),
      );
      if (
        d3.outcome.kind !== "win" ||
        d3.outcome.record.status !== "pending_lead"
      ) {
        throw new Error("Expected lead_capture win");
      }
      const leadRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${d3.outcome.record.recordId}/lead`,
        headers: p3,
        payload: { lead: { name: "李四", phone: "13900139000" } },
      });
      expect(leadRes.statusCode).toBe(200);

      // Query scoped funnel from Postgres
      const scopedRes = await app.inject({
        method: "GET",
        url: `/api/admin/analytics/funnel?activityId=${encodeURIComponent(adminFunnelId)}`,
        headers: adminHeaders,
      });
      expect(scopedRes.statusCode).toBe(200);
      const scoped = ActivityAnalyticsFunnelResponseSchema.parse(
        scopedRes.json(),
      );
      expect(scoped.activityId).toBe(adminFunnelId);
      expect(scoped.totalActivities).toBe(1);
      expect(scoped.uniqueParticipants).toBe(4);
      expect(scoped.steps).toEqual([
        { key: "init", label: "浏览初始化", count: 4, rateFromInit: 1 },
        { key: "session", label: "开始参与", count: 3, rateFromInit: 0.75 },
        { key: "finished", label: "完成挑战", count: 3, rateFromInit: 0.75 },
        { key: "eligible", label: "达标可抽", count: 2, rateFromInit: 0.5 },
        { key: "drawn", label: "发起抽奖", count: 2, rateFromInit: 0.5 },
        { key: "won", label: "成功中奖", count: 2, rateFromInit: 0.5 },
        { key: "lead_submitted", label: "提交留资", count: 1, rateFromInit: 0.25 },
        { key: "redeemed", label: "到店核销", count: 1, rateFromInit: 0.25 },
      ]);
      expect(scoped.prizeBreakdown).toEqual([
        {
          prizeId: `pg-fn-code-${runId}`,
          name: "PG核销券",
          kind: "redeem_code",
          weight: 50,
          totalStock: 8,
          remainingStock: 7,
          wonCount: 1,
          redeemedCount: 1,
        },
        {
          prizeId: `pg-fn-lead-${runId}`,
          name: "PG留资礼盒",
          kind: "lead_capture",
          weight: 50,
          totalStock: 6,
          remainingStock: 5,
          wonCount: 1,
          redeemedCount: 0,
        },
      ]);

      // Query global funnel from Postgres
      const globalRes = await app.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel",
        headers: adminHeaders,
      });
      expect(globalRes.statusCode).toBe(200);
      const globalFunnel = ActivityAnalyticsFunnelResponseSchema.parse(
        globalRes.json(),
      );
      expect(globalFunnel.activityId).toBeNull();
      expect(globalFunnel.totalActivities).toBeGreaterThanOrEqual(1);
      expect(globalFunnel.steps).toHaveLength(8);

      // Removing a previously-won prize keeps it in PG single-activity prizeBreakdown so sum(wonCount) === steps[won]
      const updatedNoCode = ActivitySnapshotSchema.parse({
        ...funnelActivity,
        prizes: [funnelActivity.prizes[1]],
      });
      const removePrizePut = await app.inject({
        method: "PUT",
        url: `/api/admin/activities/${adminFunnelId}`,
        headers: adminHeaders,
        payload: { activity: updatedNoCode },
      });
      expect(removePrizePut.statusCode).toBe(200);

      const scopedAfterRemove = ActivityAnalyticsFunnelResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: `/api/admin/analytics/funnel?activityId=${encodeURIComponent(adminFunnelId)}`,
            headers: adminHeaders,
          })
        ).json(),
      );
      const pgWonTotal =
        scopedAfterRemove.steps.find((s) => s.key === "won")?.count ?? 0;
      const pgBreakdownWonSum = scopedAfterRemove.prizeBreakdown.reduce(
        (sum, p) => sum + p.wonCount,
        0,
      );
      expect(pgBreakdownWonSum).toBe(pgWonTotal);
      expect(
        scopedAfterRemove.prizeBreakdown.find(
          (p) => p.prizeId === `pg-fn-code-${runId}`,
        ),
      ).toEqual({
        prizeId: `pg-fn-code-${runId}`,
        name: "PG核销券",
        kind: "redeem_code",
        weight: 0,
        totalStock: null,
        remainingStock: null,
        wonCount: 1,
        redeemedCount: 1,
      });
    } finally {
      await app.close();
    }
  }, 30_000);
});
