import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  ActivityAnalyticsFunnelResponseSchema,
  ActivityInitResponseSchema,
  ActivityListResponseSchema,
  ActivitySnapshotSchema,
  AdminActivityResponseSchema,
  AdminGetActivityResponseSchema,
  ApiErrorSchema,
  CreateSessionResponseSchema,
  DrawResponseSchema,
  FinishSessionResponseSchema,
  GuestAuthResponseSchema,
  LeaderboardResponseSchema,
  MyPrizesResponseSchema,
  SubmitLeadResponseSchema,
  VerifyRedeemResponseSchema,
} from "@h5-games/contract";
import { createApiServer } from "../src/app.js";
import { loadTemplateActivities } from "../src/data/seed-activities.js";
import { resolveAdminApiKeyFromEnv } from "../src/http/auth.js";
import {
  resolveParticipantAuthModeFromEnv,
  resolveParticipantTokenSecretFromEnv,
  signParticipantToken,
} from "../src/http/participant-token.js";
import {
  InMemoryRateLimiter,
  REDIS_RATE_LIMIT_LUA,
  RedisRateLimiter,
  type RedisEvalClient,
} from "../src/http/rate-limiter.js";
import { InMemoryGameStore } from "../src/store/game-store.js";

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeParticipantHeaders(input: {
  readonly id: string;
  readonly name?: string;
  readonly hostEnv?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {
    "x-participant-id": input.id,
  };
  if (input.name !== undefined) {
    headers["x-participant-name"] = encodeURIComponent(input.name);
  }
  if (input.hostEnv !== undefined) {
    headers["x-host-env"] = input.hostEnv;
  }
  return headers;
}

describe("@h5-games/api HTTP behavior", () => {
  beforeAll(async () => {
    // Warm up Fastify + light-my-request module loading outside individual test timeouts.
    const warmup = await createApiServer();
    await warmup.inject({ method: "GET", url: "/health" });
    await warmup.close();
  }, 30_000);

  it("lists seeded activities publicly and initializes with guest fallback or participant headers", async () => {
    const app = await createApiServer({
      store: new InMemoryGameStore({
        now: () => Date.parse("2026-06-01T10:00:00+08:00"),
      }),
    });

    try {
      const healthRes = await app.inject({
        method: "GET",
        url: "/health",
        headers: { origin: "http://localhost:5173" },
      });
      expect(healthRes.statusCode).toBe(200);
      expect(healthRes.headers["access-control-allow-origin"]).toBe(
        "http://localhost:5173",
      );

      const listRes = await app.inject({
        method: "GET",
        url: "/api/activities",
      });
      expect(listRes.statusCode).toBe(200);
      const list = ActivityListResponseSchema.parse(listRes.json());
      expect(list.activities.map((a) => a.activityId)).toEqual([
        "act-amber-fossil",
        "act-archery-target",
        "act-badminton-smash",
        "act-balloon-pop",
        "act-baseball-homerun",
        "act-basketball-shot",
        "act-billiards-shot",
        "act-boba-shake",
        "act-bottle-drift",
        "act-bowling-strike",
        "act-boxing-punch",
        "act-brick-breaker",
        "act-bridges-hashi",
        "act-bubble-shooter",
        "act-burger-stack",
        "act-cake-decor",
        "act-candy-jar",
        "act-cannon-blast",
        "act-capsule-vending",
        "act-cat-cafe",
        "act-chess-knight",
        "act-claw-bbq",
        "act-claw-crane",
        "act-cocktail-mix",
        "act-coffee-latte",
        "act-coin-pusher",
        "act-color-flood",
        "act-color-stroop",
        "act-crystal-prism",
        "act-cup-shuffle",
        "act-curling-slide",
        "act-dart-wheel",
        "act-dice-bobing",
        "act-dimsum-steam",
        "act-dj-scratch",
        "act-domino-chain",
        "act-dragon-drum",
        "act-drone-delivery",
        "act-duck-shoot",
        "act-emoji-equation",
        "act-firecracker-pop",
        "act-fishing-joy",
        "act-flag-quiz",
        "act-flappy-bird",
        "act-flip-card",
        "act-flower-bloom",
        "act-flower-bouquet",
        "act-fortune-cookie",
        "act-fortune-stick",
        "act-frog-cross",
        "act-fruit-slice",
        "act-gashapon",
        "act-gift-ribbon",
        "act-go-capture",
        "act-gold-miner",
        "act-golden-egg",
        "act-golf-putt",
        "act-gomoku-blitz",
        "act-guitar-hero",
        "act-hamster-run",
        "act-hex-merge",
        "act-ice-hockey",
        "act-icecream-scoop",
        "act-idiom-chain",
        "act-jade-pendant",
        "act-jump-hop",
        "act-kayak-rapids",
        "act-kite-fly",
        "act-knife-hit",
        "act-knowledge-quiz",
        "act-koi-pond",
        "act-lane-racer",
        "act-lantern-riddle",
        "act-lantern-sky",
        "act-laser-mirror",
        "act-lights-out",
        "act-link-match",
        "act-lucky-card-pack",
        "act-lucky-envelope-wall",
        "act-lucky-guess",
        "act-lucky-pot",
        "act-lucky-scratch",
        "act-luggage-pack",
        "act-magic-hat",
        "act-mahjong-pair",
        "act-marble-maze",
        "act-match-three",
        "act-math-blitz",
        "act-maze-runner",
        "act-melon-merge",
        "act-memory-match",
        "act-merge-2048",
        "act-midautumn-mooncake",
        "act-mines-sweep",
        "act-money-count",
        "act-music-box",
        "act-mystery-blindbox",
        "act-nine-grid",
        "act-nonogram-pic",
        "act-number-sprint",
        "act-origami-crane",
        "act-park-escape",
        "act-pearl-oyster",
        "act-penalty-kick",
        "act-perfume-mist",
        "act-piano-tiles",
        "act-pinata-bash",
        "act-pinball-drop",
        "act-pingpong-rally",
        "act-pipe-connect",
        "act-pizza-slice",
        "act-popcorn-pop",
        "act-pottery-wheel",
        "act-ramen-chef",
        "act-redpacket-grab",
        "act-redpacket-rain",
        "act-reversi-blitz",
        "act-rhythm-drum",
        "act-ring-toss",
        "act-river-lantern",
        "act-rocket-dodge",
        "act-safe-vault",
        "act-shake-gift",
        "act-simon-beats",
        "act-skateboard-jump",
        "act-ski-slalom",
        "act-sliding-puzzle",
        "act-slingshot-star",
        "act-slot-machine",
        "act-snake-feast",
        "act-snow-globe",
        "act-sokoban-mini",
        "act-space-shooter",
        "act-spot-odd",
        "act-spring-wheel",
        "act-stop-watch",
        "act-sudoku-mini",
        "act-surf-wave",
        "act-sushi-conveyor",
        "act-taco-truck",
        "act-tangram-fit",
        "act-tarot-oracle",
        "act-tea-pour",
        "act-tennis-rally",
        "act-tetris-drop",
        "act-tile-triple",
        "act-tower-stack",
        "act-trampoline-flip",
        "act-trash-sort",
        "act-treasure-chest",
        "act-vinyl-spin",
        "act-violin-bow",
        "act-water-sort",
        "act-wax-seal",
        "act-whack-mole",
        "act-wish-tree",
        "act-word-link",
        "act-word-scramble",
        "act-xiangqi-endgame",
        "act-zodiac-compass",
      ]);

      // Direct browser visit without auth headers falls back to guest_preview
      const guestInitRes = await app.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
      });
      expect(guestInitRes.statusCode).toBe(200);
      const guestInit = ActivityInitResponseSchema.parse(guestInitRes.json());
      expect(guestInit.participant.participantId).toBe("guest_preview");
      expect(guestInit.participant.hostEnv).toBe("browser");
      expect(guestInit.quota).toEqual({
        remainingPlaysToday: 5,
        maxPlaysPerDay: 5,
        totalPlaysUsed: 0,
      });
      expect(guestInit.prizeInventory).toEqual([
        { prizeId: "prize-giftbox", remainingStock: 3 },
        { prizeId: "prize-coffee", remainingStock: 15 },
        { prizeId: "prize-voucher", remainingStock: 30 },
        { prizeId: "prize-vip", remainingStock: 10 },
        { prizeId: "prize-miss-1", remainingStock: null },
        { prizeId: "prize-miss-2", remainingStock: null },
      ]);

      // Named WeChat participant header decoding
      const wechatInitRes = await app.inject({
        method: "GET",
        url: "/api/activities/act-midautumn-mooncake/init",
        headers: makeParticipantHeaders({
          id: "wx_user_001",
          name: "中秋测试玩家",
          hostEnv: "wechat",
        }),
      });
      expect(wechatInitRes.statusCode).toBe(200);
      const wechatInit = ActivityInitResponseSchema.parse(wechatInitRes.json());
      expect(wechatInit.participant).toEqual({
        participantId: "wx_user_001",
        displayName: "中秋测试玩家",
        hostEnv: "wechat",
      });
      expect(wechatInit.activity.engineId).toBe("falling-catch");
      expect(wechatInit.activity.skin.catcherLabel).toBe("玉兔篮");

      // Bearer token derives deterministic tok_<12hex> participant ID
      const bearerInitA = await app.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: {
          authorization: "Bearer enterprise-jwt-sample-token",
          "x-host-env": "wecom",
        },
      });
      const bearerInitB = await app.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: {
          authorization: "Bearer enterprise-jwt-sample-token",
          "x-host-env": "wecom",
        },
      });
      const parsedA = ActivityInitResponseSchema.parse(bearerInitA.json());
      const parsedB = ActivityInitResponseSchema.parse(bearerInitB.json());
      expect(parsedA.participant.participantId).toMatch(/^tok_[a-f0-9]{12}$/);
      expect(parsedA.participant.participantId).toBe(
        parsedB.participant.participantId,
      );

      // Mutating endpoints require valid credentials
      const unauthSession = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        payload: {},
      });
      expect(unauthSession.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(unauthSession.json()).code).toBe(
        "UNAUTHORIZED",
      );
    } finally {
      await app.close();
    }
  });

  it("supports wheel-lottery direct draw, exact idempotent replay, conflict detection, and daily quota limits", async () => {
    const store = new InMemoryGameStore({
      now: () => Date.parse("2026-06-01T10:00:00+08:00"),
      // Always rolls first eligible prize (prize-giftbox while stock > 0)
      rng: () => 0.01,
    });
    const app = await createApiServer({ store });
    const headers = makeParticipantHeaders({
      id: "user_wheel_1",
      name: "转盘小达人",
      hostEnv: "douyin",
    });

    try {
      const sessRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers,
        payload: { hostEnv: "douyin" },
      });
      expect(sessRes.statusCode).toBe(200);
      const session = CreateSessionResponseSchema.parse(sessRes.json());
      expect(session.remainingPlaysToday).toBe(4);

      // First draw directly from active session (minScoreToDraw is undefined)
      const drawRes1 = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/draws",
        headers,
        payload: {
          idempotencyKey: "idem-wheel-001",
          sessionId: session.sessionId,
          playToken: session.playToken,
        },
      });
      expect(drawRes1.statusCode).toBe(200);
      const draw1 = DrawResponseSchema.parse(drawRes1.json());
      expect(draw1.replayed).toBe(false);
      expect(draw1.remainingPlaysToday).toBe(4);
      expect(draw1.outcome.kind).toBe("win");
      if (draw1.outcome.kind === "win") {
        expect(draw1.outcome.record.prizeId).toBe("prize-giftbox");
        expect(draw1.outcome.record.status).toBe("pending_lead");
      }

      // Verify stock decremented from 3 -> 2
      const initAfter1 = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-spring-wheel/init",
            headers,
          })
        ).json(),
      );
      const giftboxStockAfter1 = initAfter1.prizeInventory.find(
        (i) => i.prizeId === "prize-giftbox",
      )?.remainingStock;
      expect(giftboxStockAfter1).toBe(2);

      // Replay with exact same idempotencyKey -> HTTP 200, replayed: true, identical outcome, no double decrement
      const drawResReplay = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/draws",
        headers,
        payload: {
          idempotencyKey: "idem-wheel-001",
          sessionId: session.sessionId,
          playToken: session.playToken,
        },
      });
      expect(drawResReplay.statusCode).toBe(200);
      const drawReplay = DrawResponseSchema.parse(drawResReplay.json());
      expect(drawReplay).toEqual({
        ...draw1,
        replayed: true,
      });

      const initAfterReplay = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-spring-wheel/init",
            headers,
          })
        ).json(),
      );
      expect(
        initAfterReplay.prizeInventory.find(
          (i) => i.prizeId === "prize-giftbox",
        )?.remainingStock,
      ).toBe(2);
      expect(initAfterReplay.quota.remainingPlaysToday).toBe(4);

      // Different idempotencyKey on the SAME drawn session -> 409 IDEMPOTENCY_CONFLICT
      const conflictRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/draws",
        headers,
        payload: {
          idempotencyKey: "idem-wheel-different",
          sessionId: session.sessionId,
          playToken: session.playToken,
        },
      });
      expect(conflictRes.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(conflictRes.json()).code).toBe(
        "IDEMPOTENCY_CONFLICT",
      );

      // Exhaust remaining 4 daily sessions (and test reusing an old idempotencyKey on a new session -> 409)
      let secondSession: ReturnType<typeof CreateSessionResponseSchema.parse> | null =
        null;
      for (let i = 0; i < 4; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/activities/act-spring-wheel/sessions",
          headers,
          payload: {},
        });
        expect(res.statusCode).toBe(200);
        if (i === 0) {
          secondSession = CreateSessionResponseSchema.parse(res.json());
        }
      }

      if (secondSession === null) {
        throw new Error("Expected second session to be created");
      }
      const reusedKeyOnNewSession = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/draws",
        headers,
        payload: {
          idempotencyKey: "idem-wheel-001",
          sessionId: secondSession.sessionId,
          playToken: secondSession.playToken,
        },
      });
      expect(reusedKeyOnNewSession.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(reusedKeyOnNewSession.json()).code).toBe(
        "IDEMPOTENCY_CONFLICT",
      );

      const sixthRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers,
        payload: {},
      });
      expect(sixthRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(sixthRes.json()).code).toBe("NO_PLAYS_LEFT");
    } finally {
      await app.close();
    }
  });

  it("enforces falling-catch score gate, anti-cheat checks, and leaderboard updates", async () => {
    let currentNowMs = Date.parse("2026-06-01T12:00:00+08:00");
    const store = new InMemoryGameStore({
      now: () => currentNowMs,
      rng: () => 0.2,
    });
    const app = await createApiServer({ store });
    const headers = makeParticipantHeaders({
      id: "user_catch_1",
      name: "红包接物王",
      hostEnv: "company_app",
    });

    try {
      // Pre-seeded leaderboard has 5 entries
      const initialBoard = LeaderboardResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-redpacket-rain/leaderboard",
            headers,
          })
        ).json(),
      );
      expect(initialBoard.entries).toHaveLength(5);
      expect(initialBoard.entries[0]?.score).toBe(265);
      expect(initialBoard.self).toBeNull();

      // Session 1: try drawing before finish, submit cheat score, then submit low score
      const sess1 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-redpacket-rain/sessions",
            headers,
            payload: {},
          })
        ).json(),
      );

      // Drawing on active score-gated session fails with SCORE_THRESHOLD_NOT_MET
      const earlyDraw = await app.inject({
        method: "POST",
        url: "/api/activities/act-redpacket-rain/draws",
        headers,
        payload: {
          idempotencyKey: "idem-early",
          sessionId: sess1.sessionId,
          playToken: sess1.playToken,
        },
      });
      expect(earlyDraw.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(earlyDraw.json()).code).toBe(
        "SCORE_THRESHOLD_NOT_MET",
      );

      // Anti-cheat rejects forged client durationMs when real server elapsed time is only 100ms
      currentNowMs += 100;
      const cheatServerFast = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 180,
          durationMs: 15000,
        },
      });
      expect(cheatServerFast.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(cheatServerFast.json()).code).toBe("BAD_REQUEST");

      // Anti-cheat rejects client durationMs wildly exceeding real server elapsed time (3s elapsed vs 15s claimed)
      currentNowMs += 2900;
      const cheatDrift = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 180,
          durationMs: 15000,
        },
      });
      expect(cheatDrift.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(cheatDrift.json()).code).toBe("BAD_REQUEST");

      // Advance server clock to realistic 15s gameplay
      currentNowMs += 12_000;

      // Anti-cheat rejects impossible score/duration ratio (durationMs: 200)
      const cheatFast = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 180,
          durationMs: 200,
        },
      });
      expect(cheatFast.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(cheatFast.json()).code).toBe("BAD_REQUEST");

      // Anti-cheat rejects score > 2000
      const cheatHuge = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 2500,
          durationMs: 15000,
        },
      });
      expect(cheatHuge.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(cheatHuge.json()).code).toBe("BAD_REQUEST");

      // Low score finishes cleanly but is not eligible for draw (< 60)
      const lowFinishRes = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 45,
          durationMs: 15000,
        },
      });
      expect(lowFinishRes.statusCode).toBe(200);
      const lowFinish = FinishSessionResponseSchema.parse(lowFinishRes.json());
      expect(lowFinish.acceptedScore).toBe(45);
      expect(lowFinish.eligibleForDraw).toBe(false);

      // Re-finishing the same session returns 409 SESSION_ALREADY_FINISHED
      const doubleFinish = await app.inject({
        method: "POST",
        url: `/api/sessions/${sess1.sessionId}/finish`,
        headers,
        payload: {
          playToken: sess1.playToken,
          score: 120,
          durationMs: 15000,
        },
      });
      expect(doubleFinish.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(doubleFinish.json()).code).toBe(
        "SESSION_ALREADY_FINISHED",
      );

      // Low-score session draw returns 400 SCORE_THRESHOLD_NOT_MET
      const lowDraw = await app.inject({
        method: "POST",
        url: "/api/activities/act-redpacket-rain/draws",
        headers,
        payload: {
          idempotencyKey: "idem-low-score",
          sessionId: sess1.sessionId,
          playToken: sess1.playToken,
        },
      });
      expect(lowDraw.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(lowDraw.json()).code).toBe(
        "SCORE_THRESHOLD_NOT_MET",
      );

      // Session 2: high score beats leaderboard #1 and unlocks draw
      const sess2 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-redpacket-rain/sessions",
            headers,
            payload: {},
          })
        ).json(),
      );

      currentNowMs += 15_000;

      const highFinish = FinishSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: `/api/sessions/${sess2.sessionId}/finish`,
            headers,
            payload: {
              playToken: sess2.playToken,
              score: 310,
              durationMs: 15000,
              metrics: { caughtGood: 21, caughtBonus: 4, hitHazard: 0 },
            },
          })
        ).json(),
      );
      expect(highFinish.acceptedScore).toBe(310);
      expect(highFinish.bestScore).toBe(310);
      expect(highFinish.rank).toBe(1);
      expect(highFinish.eligibleForDraw).toBe(true);

      const updatedBoard = LeaderboardResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-redpacket-rain/leaderboard?limit=5",
            headers,
          })
        ).json(),
      );
      expect(updatedBoard.entries).toHaveLength(5);
      expect(updatedBoard.entries[0]?.participantId).toBe("user_catch_1");
      expect(updatedBoard.entries[0]?.score).toBe(310);
      expect(updatedBoard.self).toEqual(updatedBoard.entries[0]);

      const unlockedDrawRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-redpacket-rain/draws",
        headers,
        payload: {
          idempotencyKey: "idem-high-score",
          sessionId: sess2.sessionId,
          playToken: sess2.playToken,
        },
      });
      expect(unlockedDrawRes.statusCode).toBe(200);
      const unlockedDraw = DrawResponseSchema.parse(unlockedDrawRes.json());
      expect(unlockedDraw.replayed).toBe(false);
    } finally {
      await app.close();
    }
  });

  it("validates lead capture ownership, required fields, state transition, and duplicate rejection", async () => {
    const store = new InMemoryGameStore({
      now: () => Date.parse("2026-06-01T14:00:00+08:00"),
      // Rolls prize-giftbox (weight 8, first in prizes list)
      rng: () => 0.01,
    });
    const app = await createApiServer({ store });
    const ownerHeaders = makeParticipantHeaders({
      id: "winner_lead_1",
      name: "礼盒得主",
    });
    const otherHeaders = makeParticipantHeaders({
      id: "intruder_2",
      name: "路人甲",
    });

    try {
      const sess = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/sessions",
            headers: ownerHeaders,
            payload: {},
          })
        ).json(),
      );

      const draw = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/draws",
            headers: ownerHeaders,
            payload: {
              idempotencyKey: "idem-lead-win",
              sessionId: sess.sessionId,
              playToken: sess.playToken,
            },
          })
        ).json(),
      );
      expect(draw.outcome.kind).toBe("win");
      if (draw.outcome.kind !== "win") {
        throw new Error("Expected win outcome");
      }
      expect(draw.outcome.record.status).toBe("pending_lead");
      const recordId = draw.outcome.record.recordId;

      // Another participant cannot submit lead for someone else's prize
      const forbiddenRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${recordId}/lead`,
        headers: otherHeaders,
        payload: {
          lead: {
            name: "冒领人",
            phone: "13900139000",
            address: "北京市朝阳区",
          },
        },
      });
      expect(forbiddenRes.statusCode).toBe(403);
      expect(ApiErrorSchema.parse(forbiddenRes.json()).code).toBe("FORBIDDEN");

      // Missing required fields & invalid phone -> 400 LEAD_VALIDATION_FAILED
      const invalidLeadRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${recordId}/lead`,
        headers: ownerHeaders,
        payload: {
          lead: {
            name: "张三",
            phone: "not-a-phone",
          },
        },
      });
      expect(invalidLeadRes.statusCode).toBe(400);
      const invalidErr = ApiErrorSchema.parse(invalidLeadRes.json());
      expect(invalidErr.code).toBe("LEAD_VALIDATION_FAILED");
      expect(invalidErr.details?.issues).toEqual([
        { field: "phone", reason: "invalid_format" },
        { field: "address", reason: "missing" },
      ]);

      // Valid lead transitions pending_lead -> lead_submitted
      const validLeadRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${recordId}/lead`,
        headers: ownerHeaders,
        payload: {
          lead: {
            name: " 张三 ",
            phone: "138-0013-8000",
            address: "上海市浦东新区张江路88号",
          },
        },
      });
      expect(validLeadRes.statusCode).toBe(200);
      const submitted = SubmitLeadResponseSchema.parse(validLeadRes.json());
      expect(submitted.record.status).toBe("lead_submitted");
      expect(submitted.record.lead).toEqual({
        name: "张三",
        phone: "138-0013-8000",
        address: "上海市浦东新区张江路88号",
      });

      // Duplicate submission -> 409 LEAD_ALREADY_SUBMITTED
      const dupLeadRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${recordId}/lead`,
        headers: ownerHeaders,
        payload: {
          lead: {
            name: "张三",
            phone: "13800138000",
            address: "上海市浦东新区张江路88号",
          },
        },
      });
      expect(dupLeadRes.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(dupLeadRes.json()).code).toBe(
        "LEAD_ALREADY_SUBMITTED",
      );

      // Reflects updated status in my-prizes
      const myPrizes = MyPrizesResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-spring-wheel/my-prizes",
            headers: ownerHeaders,
          })
        ).json(),
      );
      expect(myPrizes.records).toHaveLength(1);
      expect(myPrizes.records[0]?.status).toBe("lead_submitted");
    } finally {
      await app.close();
    }
  });

  it("enforces admin credentials on redeem verification, verifies once, and rejects duplicates, unknown, and expired codes", async () => {
    let currentNowMs = Date.parse("2026-06-01T15:00:00+08:00");
    const adminKey = "test-admin-secret-key-2026";
    const adminHeaders = { "x-admin-key": adminKey };
    const store = new InMemoryGameStore({
      now: () => currentNowMs,
      // Total weight = 100; prize-giftbox is [0,8), prize-coffee is [8,30)
      rng: () => 0.15,
    });
    const app = await createApiServer({ store, adminApiKey: adminKey });
    const headers = makeParticipantHeaders({
      id: "winner_coffee_1",
      name: "咖啡爱好者",
    });

    try {
      // Production env MUST fail closed without a strong ADMIN_API_KEY
      expect(() =>
        resolveAdminApiKeyFromEnv({ NODE_ENV: "production" }),
      ).toThrow(/ADMIN_API_KEY/);
      expect(() =>
        resolveAdminApiKeyFromEnv({
          NODE_ENV: "production",
          ADMIN_API_KEY: "too-short",
        }),
      ).toThrow(/ADMIN_API_KEY/);
      expect(
        resolveAdminApiKeyFromEnv({
          NODE_ENV: "production",
          ADMIN_API_KEY: "strong-prod-admin-key-2026",
        }),
      ).toBe("strong-prod-admin-key-2026");

      // Win 1: valid redeem code verification
      const sess1 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/sessions",
            headers,
            payload: {},
          })
        ).json(),
      );
      const draw1 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/draws",
            headers,
            payload: {
              idempotencyKey: "idem-coffee-1",
              sessionId: sess1.sessionId,
              playToken: sess1.playToken,
            },
          })
        ).json(),
      );
      expect(draw1.outcome.kind).toBe("win");
      if (
        draw1.outcome.kind !== "win" ||
        draw1.outcome.record.status !== "issued"
      ) {
        throw new Error("Expected issued redeem_code record");
      }

      const redeemCode = draw1.outcome.record.redeemCode;
      expect(redeemCode).toMatch(/^CF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

      // Unauthenticated request -> 401 UNAUTHORIZED (code remains unredeemed)
      const unauthVerify = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        payload: {
          code: redeemCode,
          operatorId: "intruder",
        },
      });
      expect(unauthVerify.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(unauthVerify.json()).code).toBe(
        "UNAUTHORIZED",
      );

      // Wrong admin key -> 403 FORBIDDEN (code remains unredeemed)
      const wrongKeyVerify = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": "wrong-admin-secret" },
        payload: {
          code: redeemCode,
          operatorId: "intruder",
        },
      });
      expect(wrongKeyVerify.statusCode).toBe(403);
      expect(ApiErrorSchema.parse(wrongKeyVerify.json()).code).toBe(
        "FORBIDDEN",
      );

      // Verify with lowercase + spaces (normalized at boundary) and valid x-admin-key
      const verifyRes = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: adminHeaders,
        payload: {
          code: `  ${redeemCode.toLowerCase()}  `,
          operatorId: "barista-007",
        },
      });
      expect(verifyRes.statusCode).toBe(200);
      const verified = VerifyRedeemResponseSchema.parse(verifyRes.json());
      expect(verified.verified).toBe(true);
      expect(verified.record.status).toBe("redeemed");
      expect(verified.record.operatorId).toBe("barista-007");
      expect(verified.record.redeemCode).toBe(redeemCode);

      // Second verify using Authorization Bearer admin token returns 409 REDEEM_CODE_ALREADY_REDEEMED
      const doubleVerify = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { authorization: `Bearer ${adminKey}` },
        payload: {
          code: redeemCode,
          operatorId: "barista-008",
        },
      });
      expect(doubleVerify.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(doubleVerify.json()).code).toBe(
        "REDEEM_CODE_ALREADY_REDEEMED",
      );

      // Unknown code returns 404 REDEEM_CODE_NOT_FOUND
      const unknownRes = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: adminHeaders,
        payload: {
          code: "CF-ZZZZ-9999",
          operatorId: "barista-007",
        },
      });
      expect(unknownRes.statusCode).toBe(404);
      expect(ApiErrorSchema.parse(unknownRes.json()).code).toBe(
        "REDEEM_CODE_NOT_FOUND",
      );

      // Win 2: advance clock past expiresAt (2027-12-31T23:59:59+08:00) -> 400 REDEEM_CODE_EXPIRED
      const sess2 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/sessions",
            headers,
            payload: {},
          })
        ).json(),
      );
      const draw2 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-spring-wheel/draws",
            headers,
            payload: {
              idempotencyKey: "idem-coffee-2",
              sessionId: sess2.sessionId,
              playToken: sess2.playToken,
            },
          })
        ).json(),
      );
      if (
        draw2.outcome.kind !== "win" ||
        draw2.outcome.record.status !== "issued"
      ) {
        throw new Error("Expected second issued redeem_code record");
      }

      currentNowMs = Date.parse("2028-01-02T00:00:00+08:00");
      const expiredRes = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: adminHeaders,
        payload: {
          code: draw2.outcome.record.redeemCode,
          operatorId: "barista-007",
        },
      });
      expect(expiredRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(expiredRes.json()).code).toBe(
        "REDEEM_CODE_EXPIRED",
      );
    } finally {
      await app.close();
    }
  });

  it("handles 100-way concurrent draws with exactly 10 wins, zero oversell, and globally unique redeem codes", async () => {
    const stressActivity = ActivitySnapshotSchema.parse({
      activityId: "act-stress-zero-oversell",
      title: "百人并发零超发压力测试",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: "2025-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {},
      rules: {
        maxPlaysPerDay: 3,
        rulesText: ["并发压力测试"],
      },
      share: {
        title: "压力测试",
        description: "100并发零超发",
        imageUrl: "/assets/stress.png",
      },
      prizes: [
        {
          prizeId: "stress-redeem-6",
          kind: "redeem_code",
          name: "限量兑换码",
          imageUrl: "/assets/code.png",
          weight: 60,
          totalStock: 6,
          instructions: "核销测试",
          expiresAt: "2027-12-31T23:59:59+08:00",
        },
        {
          prizeId: "stress-lead-4",
          kind: "lead_capture",
          name: "限量实物礼盒",
          imageUrl: "/assets/gift.png",
          weight: 40,
          totalStock: 4,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "stress-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 5,
        },
      ],
    });

    const store = new InMemoryGameStore({
      activities: [stressActivity],
      now: () => Date.parse("2026-06-01T16:00:00+08:00"),
      rng: createSeededRng(20260601),
    });
    const app = await createApiServer({ store });

    try {
      const participants = Array.from({ length: 100 }, (_, index) => ({
        id: `stress_user_${String(index + 1).padStart(3, "0")}`,
        idemKey: `stress_idem_${String(index + 1).padStart(3, "0")}`,
      }));

      const drawResults = await Promise.all(
        participants.map(async (participant) => {
          const headers = makeParticipantHeaders({
            id: participant.id,
            name: `压测用户${participant.id}`,
            hostEnv: "wechat",
          });

          const sessionRes = await app.inject({
            method: "POST",
            url: "/api/activities/act-stress-zero-oversell/sessions",
            headers,
            payload: {},
          });
          expect(sessionRes.statusCode).toBe(200);
          const session = CreateSessionResponseSchema.parse(sessionRes.json());

          const drawRes = await app.inject({
            method: "POST",
            url: "/api/activities/act-stress-zero-oversell/draws",
            headers,
            payload: {
              idempotencyKey: participant.idemKey,
              sessionId: session.sessionId,
              playToken: session.playToken,
            },
          });
          expect(drawRes.statusCode).toBe(200);
          return DrawResponseSchema.parse(drawRes.json());
        }),
      );

      expect(drawResults).toHaveLength(100);

      let totalWins = 0;
      let redeemWins = 0;
      let leadWins = 0;
      let misses = 0;
      const issuedCodes: string[] = [];

      for (const result of drawResults) {
        if (result.outcome.kind === "miss") {
          misses += 1;
          continue;
        }
        totalWins += 1;
        if (result.outcome.record.status === "issued") {
          redeemWins += 1;
          issuedCodes.push(result.outcome.record.redeemCode);
        } else if (result.outcome.record.status === "pending_lead") {
          leadWins += 1;
        }
      }

      expect(totalWins).toBe(10);
      expect(redeemWins).toBe(6);
      expect(leadWins).toBe(4);
      expect(misses).toBe(90);

      // Every issued redeem code must be globally unique and formatted CF-XXXX-XXXX
      expect(new Set(issuedCodes).size).toBe(6);
      for (const code of issuedCodes) {
        expect(code).toMatch(/^CF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      }

      // Remaining stock on server must be exactly 0 (never negative)
      const finalInit = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-stress-zero-oversell/init",
          })
        ).json(),
      );
      expect(finalInit.prizeInventory).toEqual([
        { prizeId: "stress-redeem-6", remainingStock: 0 },
        { prizeId: "stress-lead-4", remainingStock: 0 },
        { prizeId: "stress-miss", remainingStock: null },
      ]);
    } finally {
      await app.close();
    }
  });

  it("loads activities strictly from templates/*.json and rejects duplicate activityIds or empty dirs", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "h5-games-tpl-loader-"));
    try {
      expect(() => loadTemplateActivities(tmpDir)).toThrow(
        /No activity template JSON files/,
      );

      const validSample = loadTemplateActivities()[0];
      expect(validSample).toBeDefined();
      if (!validSample) {
        return;
      }

      writeFileSync(
        path.join(tmpDir, "a.json"),
        JSON.stringify(validSample, null, 2),
        "utf8",
      );
      writeFileSync(
        path.join(tmpDir, "b.json"),
        JSON.stringify(validSample, null, 2),
        "utf8",
      );

      expect(() => loadTemplateActivities(tmpDir)).toThrow(
        /Duplicate activityId/,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("resets daily play quota at Asia/Shanghai midnight (+08:00) and not at UTC midnight (08:00 +08:00)", async () => {
    let currentNowMs = Date.parse("2026-06-01T23:55:00+08:00");
    const store = new InMemoryGameStore({
      now: () => currentNowMs,
    });
    const app = await createApiServer({ store });
    const headers = makeParticipantHeaders({
      id: "user_tz_midnight",
      name: "零点测试玩家",
    });

    try {
      // Exhaust all 5 plays just before Beijing midnight (still 15:55 UTC)
      for (let i = 0; i < 5; i += 1) {
        const res = await app.inject({
          method: "POST",
          url: "/api/activities/act-spring-wheel/sessions",
          headers,
          payload: {},
        });
        expect(res.statusCode).toBe(200);
      }

      const exhaustedRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers,
        payload: {},
      });
      expect(exhaustedRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(exhaustedRes.json()).code).toBe(
        "NO_PLAYS_LEFT",
      );

      // Cross Beijing midnight to 00:05 +08:00 (still 2026-06-01 16:05 UTC)
      currentNowMs = Date.parse("2026-06-02T00:05:00+08:00");
      const afterMidnightInit = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-spring-wheel/init",
            headers,
          })
        ).json(),
      );
      expect(afterMidnightInit.quota).toEqual({
        remainingPlaysToday: 5,
        maxPlaysPerDay: 5,
        totalPlaysUsed: 5,
      });

      const firstNewDayRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers,
        payload: {},
      });
      expect(firstNewDayRes.statusCode).toBe(200);
      expect(
        CreateSessionResponseSchema.parse(firstNewDayRes.json())
          .remainingPlaysToday,
      ).toBe(4);

      // Advance across UTC midnight (07:55 +08:00 -> 08:05 +08:00): must NOT reset
      currentNowMs = Date.parse("2026-06-02T07:55:00+08:00");
      const beforeUtcMidnightRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers,
        payload: {},
      });
      expect(beforeUtcMidnightRes.statusCode).toBe(200);
      expect(
        CreateSessionResponseSchema.parse(beforeUtcMidnightRes.json())
          .remainingPlaysToday,
      ).toBe(3);

      currentNowMs = Date.parse("2026-06-02T08:05:00+08:00");
      const afterUtcMidnightInit = ActivityInitResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/activities/act-spring-wheel/init",
            headers,
          })
        ).json(),
      );
      expect(afterUtcMidnightInit.quota.remainingPlaysToday).toBe(3);
    } finally {
      await app.close();
    }
  });

  it("enforces HMAC-signed participant tokens in signed mode and rejects tampered or expired h5p tokens in all modes", async () => {
    expect(() =>
      resolveParticipantTokenSecretFromEnv({ NODE_ENV: "production" }),
    ).toThrow(/PARTICIPANT_TOKEN_SECRET/);
    expect(() =>
      resolveParticipantTokenSecretFromEnv({
        NODE_ENV: "production",
        PARTICIPANT_TOKEN_SECRET: "short-secret",
      }),
    ).toThrow(/PARTICIPANT_TOKEN_SECRET/);
    expect(
      resolveParticipantTokenSecretFromEnv({
        NODE_ENV: "production",
        PARTICIPANT_TOKEN_SECRET: "prod-participant-hmac-secret-2026",
      }),
    ).toBe("prod-participant-hmac-secret-2026");

    expect(resolveParticipantAuthModeFromEnv({ NODE_ENV: "production" })).toBe(
      "signed",
    );
    expect(resolveParticipantAuthModeFromEnv({ NODE_ENV: "development" })).toBe(
      "compat",
    );
    expect(() =>
      resolveParticipantAuthModeFromEnv({ PARTICIPANT_AUTH_MODE: "strict" }),
    ).toThrow(/PARTICIPANT_AUTH_MODE/);

    let currentNowMs = Date.parse("2026-06-01T10:00:00+08:00");
    const secret = "unit-test-signed-participant-secret";
    const store = new InMemoryGameStore({
      now: () => currentNowMs,
      rng: () => 0.15,
    });
    const signedApp = await createApiServer({
      store,
      participantAuthMode: "signed",
      participantTokenSecret: secret,
      now: () => currentNowMs,
    });

    try {
      const health = await signedApp.inject({ method: "GET", url: "/health" });
      expect(health.statusCode).toBe(200);
      expect(health.json().authMode).toBe("signed");

      // Issue server-signed guest session token
      const authRes = await signedApp.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: { hostEnv: "wechat", displayName: "签名玩家" },
      });
      expect(authRes.statusCode).toBe(200);
      const guestAuth = GuestAuthResponseSchema.parse(authRes.json());
      expect(guestAuth.token.startsWith("h5p.")).toBe(true);
      expect(guestAuth.participant.participantId).toMatch(/^guest_[a-f0-9]{12}$/);
      expect(guestAuth.participant.displayName).toBe("签名玩家");
      expect(guestAuth.participant.hostEnv).toBe("wechat");

      const signedHeaders = {
        authorization: `Bearer ${guestAuth.token}`,
        "x-host-env": "wechat",
      };

      // Valid signed token works end to end
      const initRes = await signedApp.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: signedHeaders,
      });
      expect(initRes.statusCode).toBe(200);
      const init = ActivityInitResponseSchema.parse(initRes.json());
      expect(init.participant).toEqual(guestAuth.participant);

      const sessRes = await signedApp.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: signedHeaders,
        payload: {},
      });
      expect(sessRes.statusCode).toBe(200);
      const session = CreateSessionResponseSchema.parse(sessRes.json());

      const drawRes = await signedApp.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/draws",
        headers: signedHeaders,
        payload: {
          idempotencyKey: "signed-draw-001",
          sessionId: session.sessionId,
          playToken: session.playToken,
        },
      });
      expect(drawRes.statusCode).toBe(200);

      const myPrizesRes = await signedApp.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/my-prizes",
        headers: signedHeaders,
      });
      expect(myPrizesRes.statusCode).toBe(200);
      expect(MyPrizesResponseSchema.parse(myPrizesRes.json()).records).toHaveLength(
        1,
      );

      // Spoofed x-participant-id is rejected on mutating endpoints and ignored on /init
      const spoofedSession = await signedApp.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: makeParticipantHeaders({
          id: guestAuth.participant.participantId,
          name: "伪造用户",
        }),
        payload: {},
      });
      expect(spoofedSession.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(spoofedSession.json()).code).toBe(
        "UNAUTHORIZED",
      );

      const spoofedInit = await signedApp.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: makeParticipantHeaders({
          id: guestAuth.participant.participantId,
          name: "伪造用户",
        }),
      });
      expect(spoofedInit.statusCode).toBe(200);
      expect(
        ActivityInitResponseSchema.parse(spoofedInit.json()).participant
          .participantId,
      ).toBe("guest_preview");

      // Unsigned bearer token is rejected in signed mode
      const unsignedBearer = await signedApp.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: { authorization: "Bearer unsigned-legacy-token" },
        payload: {},
      });
      expect(unsignedBearer.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(unsignedBearer.json()).code).toBe(
        "UNAUTHORIZED",
      );

      // Tampered h5p token is rejected with 401
      const tamperedToken = `${guestAuth.token.slice(0, -1)}${
        guestAuth.token.endsWith("A") ? "B" : "A"
      }`;
      const tamperedInit = await signedApp.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: { authorization: `Bearer ${tamperedToken}` },
      });
      expect(tamperedInit.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(tamperedInit.json()).code).toBe(
        "UNAUTHORIZED",
      );

      // Token signed with a different secret is rejected
      const wrongSecretSigned = signParticipantToken({
        participant: guestAuth.participant,
        secret: "different-attacker-secret-key",
        nowMs: currentNowMs,
      });
      const wrongSecretSession = await signedApp.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: { authorization: `Bearer ${wrongSecretSigned.token}` },
        payload: {},
      });
      expect(wrongSecretSession.statusCode).toBe(401);

      // Advance clock past 7-day token TTL -> expired token returns 401
      currentNowMs += 8 * 24 * 60 * 60 * 1000;
      const expiredInit = await signedApp.inject({
        method: "GET",
        url: "/api/activities/act-spring-wheel/init",
        headers: signedHeaders,
      });
      expect(expiredInit.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(expiredInit.json()).code).toBe(
        "UNAUTHORIZED",
      );

      // Even in compat mode, a tampered h5p token MUST fail with 401 (never fall back to x-participant-id)
      const compatApp = await createApiServer({
        store,
        ownStore: false,
        participantAuthMode: "compat",
        participantTokenSecret: secret,
        now: () => currentNowMs,
      });
      try {
        const compatTampered = await compatApp.inject({
          method: "POST",
          url: "/api/activities/act-spring-wheel/sessions",
          headers: {
            authorization: `Bearer ${tamperedToken}`,
            "x-participant-id": "fallback_should_not_be_used",
          },
          payload: {},
        });
        expect(compatTampered.statusCode).toBe(401);
        expect(ApiErrorSchema.parse(compatTampered.json()).code).toBe(
          "UNAUTHORIZED",
        );
      } finally {
        await compatApp.close();
      }
    } finally {
      await signedApp.close();
    }
  });

  it("enforces atomic rate limits with 429 RATE_LIMITED, Retry-After headers, and Redis Lua contract", async () => {
    let currentNowMs = Date.parse("2026-06-01T18:00:00+08:00");

    // 1. InMemoryRateLimiter window accounting and rollover
    const memLimiter = new InMemoryRateLimiter({ now: () => currentNowMs });
    const d1 = await memLimiter.consume({
      scope: "test",
      key: "k1",
      limit: 2,
      windowMs: 10_000,
    });
    expect(d1).toEqual({
      allowed: true,
      limit: 2,
      remaining: 1,
      resetAfterSec: 10,
    });
    const d2 = await memLimiter.consume({
      scope: "test",
      key: "k1",
      limit: 2,
      windowMs: 10_000,
    });
    expect(d2).toEqual({
      allowed: true,
      limit: 2,
      remaining: 0,
      resetAfterSec: 10,
    });
    const d3 = await memLimiter.consume({
      scope: "test",
      key: "k1",
      limit: 2,
      windowMs: 10_000,
    });
    expect(d3).toEqual({
      allowed: false,
      limit: 2,
      remaining: 0,
      retryAfterSec: 10,
    });

    currentNowMs += 10_001;
    const d4 = await memLimiter.consume({
      scope: "test",
      key: "k1",
      limit: 2,
      windowMs: 10_000,
    });
    expect(d4.allowed).toBe(true);
    expect(d4.remaining).toBe(1);

    // 2. RedisRateLimiter Lua invocation contract
    const redisCounts = new Map<string, number>();
    const seenScripts: string[] = [];
    const seenKeys: string[] = [];
    const fakeRedis: RedisEvalClient = {
      async eval(script, numkeys, ...args) {
        seenScripts.push(script);
        expect(numkeys).toBe(1);
        const key = String(args[0]);
        const windowMs = Number(args[1]);
        seenKeys.push(key);
        const next = (redisCounts.get(key) ?? 0) + 1;
        redisCounts.set(key, next);
        return [next, windowMs];
      },
    };
    const redisLimiter = new RedisRateLimiter({
      redis: fakeRedis,
      keyPrefix: "h5test",
    });
    const r1 = await redisLimiter.consume({
      scope: "guest_auth_ip",
      key: "127.0.0.1",
      limit: 1,
      windowMs: 30_000,
    });
    const r2 = await redisLimiter.consume({
      scope: "guest_auth_ip",
      key: "127.0.0.1",
      limit: 1,
      windowMs: 30_000,
    });
    expect(seenScripts[0]).toBe(REDIS_RATE_LIMIT_LUA);
    expect(seenKeys[0]).toBe("h5test:rl:guest_auth_ip:127.0.0.1");
    expect(r1).toEqual({
      allowed: true,
      limit: 1,
      remaining: 0,
      resetAfterSec: 30,
    });
    expect(r2).toEqual({
      allowed: false,
      limit: 1,
      remaining: 0,
      retryAfterSec: 30,
    });

    // 3. HTTP endpoints return 429 RATE_LIMITED + Retry-After + x-ratelimit-* headers
    const store = new InMemoryGameStore({ now: () => currentNowMs });
    const app = await createApiServer({
      store,
      now: () => currentNowMs,
      rateLimits: {
        guestAuthByIp: { max: 2, windowMs: 60_000 },
        gameplayByParticipant: { max: 2, windowMs: 60_000 },
        gameplayByIp: { max: 100, windowMs: 60_000 },
        adminRedeemByIp: { max: 2, windowMs: 60_000 },
      },
    });

    try {
      // Guest auth rate limit (2 allowed, 3rd -> 429)
      const g1 = await app.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: {},
      });
      const g2 = await app.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: {},
      });
      const g3 = await app.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: {},
      });
      expect(g1.statusCode).toBe(200);
      expect(g1.headers["x-ratelimit-limit"]).toBe("2");
      expect(g1.headers["x-ratelimit-remaining"]).toBe("1");
      expect(g2.statusCode).toBe(200);
      expect(g2.headers["x-ratelimit-remaining"]).toBe("0");
      expect(g3.statusCode).toBe(429);
      expect(g3.headers["retry-after"]).toBe("60");
      expect(ApiErrorSchema.parse(g3.json()).code).toBe("RATE_LIMITED");

      // Per-participant gameplay rate limit (2 allowed, 3rd -> 429)
      const playerHeaders = makeParticipantHeaders({ id: "rl_player_1" });
      const s1 = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: playerHeaders,
        payload: {},
      });
      const s2 = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: playerHeaders,
        payload: {},
      });
      const s3 = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: playerHeaders,
        payload: {},
      });
      expect(s1.statusCode).toBe(200);
      expect(s2.statusCode).toBe(200);
      expect(s3.statusCode).toBe(429);
      expect(s3.headers["retry-after"]).toBe("60");
      expect(ApiErrorSchema.parse(s3.json()).code).toBe("RATE_LIMITED");

      // Different participant is isolated and still allowed
      const otherPlayerRes = await app.inject({
        method: "POST",
        url: "/api/activities/act-spring-wheel/sessions",
        headers: makeParticipantHeaders({ id: "rl_player_2" }),
        payload: {},
      });
      expect(otherPlayerRes.statusCode).toBe(200);

      // Admin redeem endpoint rate limit guards against key brute-force
      const a1 = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": "wrong-key-1" },
        payload: { code: "CF-0000-0000", operatorId: "staff" },
      });
      const a2 = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": "wrong-key-2" },
        payload: { code: "CF-0000-0000", operatorId: "staff" },
      });
      const a3 = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: { "x-admin-key": "wrong-key-3" },
        payload: { code: "CF-0000-0000", operatorId: "staff" },
      });
      expect(a1.statusCode).toBe(403);
      expect(a2.statusCode).toBe(403);
      expect(a3.statusCode).toBe(429);
      expect(ApiErrorSchema.parse(a3.json()).code).toBe("RATE_LIMITED");

      // Advancing past 60s window restores access
      currentNowMs += 60_001;
      const gAfterWindow = await app.inject({
        method: "POST",
        url: "/api/auth/guest",
        payload: {},
      });
      expect(gAfterWindow.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("enforces admin auth + rate limits on activity CRUD & analytics routes, validates invariants, and preserves consumed stock on edit", async () => {
    const adminKey = "admin-crud-secret-key-2026";
    const adminHeaders = { "x-admin-key": adminKey };
    let currentNowMs = Date.parse("2026-06-05T10:00:00+08:00");
    // Always roll first eligible prize ("crud-p1")
    const store = new InMemoryGameStore({
      activities: [],
      now: () => currentNowMs,
      rng: () => 0.01,
    });
    const app = await createApiServer({
      store,
      adminApiKey: adminKey,
      now: () => currentNowMs,
      rateLimits: {
        adminRedeemByIp: { max: 50, windowMs: 60_000 },
      },
    });

    const baseActivity = ActivitySnapshotSchema.parse({
      activityId: "act-admin-crud-01",
      title: "SaaS 后台创建测试活动",
      subtitle: "初始版本",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#e11d48", accentColor: "#f59e0b" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "分享标题",
        description: "分享描述",
        imageUrl: "/assets/share.png",
      },
      prizes: [
        {
          prizeId: "crud-p1",
          kind: "redeem_code",
          name: "一等奖咖啡券",
          imageUrl: "/assets/p1.png",
          weight: 60,
          totalStock: 5,
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "crud-p2",
          kind: "lead_capture",
          name: "二等奖礼盒",
          imageUrl: "/assets/p2.png",
          weight: 30,
          totalStock: 3,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "crud-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 10,
        },
      ],
      engineParams: { spinDurationMs: 3200 },
    });

    try {
      // 1. All 4 new admin routes fail closed with 401 when missing key and 403 when wrong key
      const protectedCalls: readonly {
        readonly method: "GET" | "POST" | "PUT";
        readonly url: string;
        readonly payload?: Record<string, unknown>;
      }[] = [
        { method: "GET", url: "/api/admin/activities/act-admin-crud-01" },
        {
          method: "POST",
          url: "/api/admin/activities",
          payload: { activity: baseActivity },
        },
        {
          method: "PUT",
          url: "/api/admin/activities/act-admin-crud-01",
          payload: { activity: baseActivity },
        },
        { method: "GET", url: "/api/admin/analytics/funnel" },
      ];

      for (const req of protectedCalls) {
        const noAuth = await app.inject({
          method: req.method,
          url: req.url,
          ...(req.payload !== undefined ? { payload: req.payload } : {}),
        });
        expect(noAuth.statusCode).toBe(401);
        expect(ApiErrorSchema.parse(noAuth.json()).code).toBe("UNAUTHORIZED");

        const badAuth = await app.inject({
          method: req.method,
          url: req.url,
          headers: { "x-admin-key": "wrong-key" },
          ...(req.payload !== undefined ? { payload: req.payload } : {}),
        });
        expect(badAuth.statusCode).toBe(403);
        expect(ApiErrorSchema.parse(badAuth.json()).code).toBe("FORBIDDEN");
      }

      // 2. Validation failures on POST/PUT
      const badDateRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: {
          activity: {
            ...baseActivity,
            startsAt: "2028-01-01T00:00:00+08:00",
            endsAt: "2027-01-01T00:00:00+08:00",
          },
        },
      });
      expect(badDateRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(badDateRes.json()).code).toBe("BAD_REQUEST");

      const dupPrizeRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: {
          activity: {
            ...baseActivity,
            prizes: [baseActivity.prizes[0], baseActivity.prizes[0]],
          },
        },
      });
      expect(dupPrizeRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(dupPrizeRes.json()).code).toBe("BAD_REQUEST");

      const zeroWeightRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: {
          activity: {
            ...baseActivity,
            prizes: [
              {
                prizeId: "crud-zero",
                kind: "none",
                name: "零权重",
                imageUrl: "/assets/miss.png",
                weight: 0,
              },
            ],
          },
        },
      });
      expect(zeroWeightRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(zeroWeightRes.json()).code).toBe("BAD_REQUEST");

      // PUT on non-existent activity -> 404 NOT_FOUND
      const putMissingRes = await app.inject({
        method: "PUT",
        url: "/api/admin/activities/act-admin-crud-01",
        headers: adminHeaders,
        payload: { activity: baseActivity },
      });
      expect(putMissingRes.statusCode).toBe(404);
      expect(ApiErrorSchema.parse(putMissingRes.json()).code).toBe("NOT_FOUND");

      // 3. Create activity succeeds -> created: true
      const createRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: { activity: baseActivity },
      });
      expect(createRes.statusCode).toBe(200);
      const created = AdminActivityResponseSchema.parse(createRes.json());
      expect(created.created).toBe(true);
      expect(created.activity.activityId).toBe("act-admin-crud-01");

      // Duplicate POST -> 409 CONFLICT
      const conflictRes = await app.inject({
        method: "POST",
        url: "/api/admin/activities",
        headers: adminHeaders,
        payload: { activity: baseActivity },
      });
      expect(conflictRes.statusCode).toBe(409);
      expect(ApiErrorSchema.parse(conflictRes.json()).code).toBe("CONFLICT");

      // PUT with mismatched path vs body activityId -> 400 BAD_REQUEST
      const mismatchRes = await app.inject({
        method: "PUT",
        url: "/api/admin/activities/act-other-id",
        headers: adminHeaders,
        payload: { activity: baseActivity },
      });
      expect(mismatchRes.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(mismatchRes.json()).code).toBe("BAD_REQUEST");

      // GET /api/admin/activities/:id returns activity + inventory without recording init event
      const getAdmin1 = await app.inject({
        method: "GET",
        url: "/api/admin/activities/act-admin-crud-01",
        headers: { authorization: `Bearer ${adminKey}` },
      });
      expect(getAdmin1.statusCode).toBe(200);
      const fetched1 = AdminGetActivityResponseSchema.parse(getAdmin1.json());
      expect(fetched1.prizeInventory).toEqual([
        { prizeId: "crud-p1", remainingStock: 5 },
        { prizeId: "crud-p2", remainingStock: 3 },
        { prizeId: "crud-miss", remainingStock: null },
      ]);

      // Win crud-p1 twice (remaining drops 5 -> 3)
      const playerHeaders = makeParticipantHeaders({ id: "crud_winner_1" });
      for (let i = 1; i <= 2; i += 1) {
        const s = CreateSessionResponseSchema.parse(
          (
            await app.inject({
              method: "POST",
              url: "/api/activities/act-admin-crud-01/sessions",
              headers: playerHeaders,
              payload: {},
            })
          ).json(),
        );
        const d = DrawResponseSchema.parse(
          (
            await app.inject({
              method: "POST",
              url: "/api/activities/act-admin-crud-01/draws",
              headers: playerHeaders,
              payload: {
                idempotencyKey: `crud-idem-${i}`,
                sessionId: s.sessionId,
                playToken: s.playToken,
              },
            })
          ).json(),
        );
        expect(d.outcome.kind).toBe("win");
      }

      // 4. Edit activity: increase crud-p1 stock 5 -> 8, remove crud-p2, add crud-p3 (stock 4)
      const edited1 = ActivitySnapshotSchema.parse({
        ...baseActivity,
        title: "SaaS 后台更新版本",
        prizes: [
          {
            ...baseActivity.prizes[0],
            totalStock: 8,
          },
          {
            prizeId: "crud-p3",
            kind: "redeem_code",
            name: "新增三等奖",
            imageUrl: "/assets/p3.png",
            weight: 30,
            totalStock: 4,
            instructions: "核销",
            expiresAt: "2028-12-31T23:59:59+08:00",
          },
          baseActivity.prizes[2],
        ],
      });
      const updateRes1 = await app.inject({
        method: "PUT",
        url: "/api/admin/activities/act-admin-crud-01",
        headers: adminHeaders,
        payload: { activity: edited1 },
      });
      expect(updateRes1.statusCode).toBe(200);
      expect(AdminActivityResponseSchema.parse(updateRes1.json()).created).toBe(
        false,
      );

      // Remaining stock for crud-p1 MUST be 8 - 2 = 6 (consumed 2 NOT resurrected!)
      const getAfterEdit1 = AdminGetActivityResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/admin/activities/act-admin-crud-01",
            headers: adminHeaders,
          })
        ).json(),
      );
      expect(getAfterEdit1.activity.title).toBe("SaaS 后台更新版本");
      expect(getAfterEdit1.prizeInventory).toEqual([
        { prizeId: "crud-p1", remainingStock: 6 },
        { prizeId: "crud-p3", remainingStock: 4 },
        { prizeId: "crud-miss", remainingStock: null },
      ]);

      // 5. Lower crud-p1 totalStock to 1 (< 2 already won) -> clamps to 0 (never negative)
      const editedClamp = ActivitySnapshotSchema.parse({
        ...edited1,
        status: "paused",
        prizes: [
          {
            ...baseActivity.prizes[0],
            totalStock: 1,
          },
          edited1.prizes[1],
          edited1.prizes[2],
        ],
      });
      const updateRes2 = await app.inject({
        method: "PUT",
        url: "/api/admin/activities/act-admin-crud-01",
        headers: adminHeaders,
        payload: { activity: editedClamp },
      });
      expect(updateRes2.statusCode).toBe(200);

      const getAfterClamp = AdminGetActivityResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/admin/activities/act-admin-crud-01",
            headers: adminHeaders,
          })
        ).json(),
      );
      expect(getAfterClamp.activity.status).toBe("paused");
      expect(getAfterClamp.prizeInventory[0]).toEqual({
        prizeId: "crud-p1",
        remainingStock: 0,
      });

      // Paused status takes effect immediately on C-end sessions
      const pausedSession = await app.inject({
        method: "POST",
        url: "/api/activities/act-admin-crud-01/sessions",
        headers: playerHeaders,
        payload: {},
      });
      expect(pausedSession.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(pausedSession.json()).code).toBe(
        "ACTIVITY_INACTIVE",
      );
    } finally {
      await app.close();
    }

    // 6. Rate limiting on new admin endpoints (max 2 -> 3rd returns 429 RATE_LIMITED)
    const rlApp = await createApiServer({
      store: new InMemoryGameStore({ activities: [], now: () => currentNowMs }),
      adminApiKey: adminKey,
      now: () => currentNowMs,
      rateLimits: {
        adminRedeemByIp: { max: 2, windowMs: 60_000 },
      },
    });
    try {
      const r1 = await rlApp.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel",
        headers: adminHeaders,
      });
      const r2 = await rlApp.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel",
        headers: adminHeaders,
      });
      const r3 = await rlApp.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel",
        headers: adminHeaders,
      });
      expect(r1.statusCode).toBe(200);
      expect(r2.statusCode).toBe(200);
      expect(r3.statusCode).toBe(429);
      expect(ApiErrorSchema.parse(r3.json()).code).toBe("RATE_LIMITED");
    } finally {
      await rlApp.close();
    }
  });

  it("computes accurate 8-step conversion funnel metrics and per-prize breakdown for single and global scopes", async () => {
    const adminKey = "funnel-admin-secret-2026";
    const adminHeaders = { "x-admin-key": adminKey };
    let currentNowMs = Date.parse("2026-06-10T10:00:00+08:00");
    // Draw 1 hits code (0.1), Draw 2 hits lead (0.6), Draw 3 hits miss (0.95)
    let drawSeq = 0;
    const rolls = [0.1, 0.6, 0.95];

    const scoreActivity = ActivitySnapshotSchema.parse({
      activityId: "act-funnel-score",
      title: "漏斗测试计分赛",
      engineId: "falling-catch",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#2563eb" },
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 100,
        gameDurationSec: 20,
        rulesText: ["达到100分可抽奖"],
      },
      share: {
        title: "漏斗测试",
        description: "漏斗统计",
        imageUrl: "/assets/funnel.png",
      },
      prizes: [
        {
          prizeId: "fn-code",
          kind: "redeem_code",
          name: "核销咖啡券",
          imageUrl: "/assets/coffee.png",
          weight: 40,
          totalStock: 10,
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "fn-lead",
          kind: "lead_capture",
          name: "留资礼盒",
          imageUrl: "/assets/box.png",
          weight: 40,
          totalStock: 5,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "fn-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 20,
        },
      ],
      engineParams: {},
    });

    const lotteryActivity = ActivitySnapshotSchema.parse({
      activityId: "act-funnel-lottery",
      title: "漏斗测试纯抽奖",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#e11d48" },
      rules: { maxPlaysPerDay: 5, rulesText: ["直接抽奖"] },
      share: {
        title: "抽奖",
        description: "直接抽",
        imageUrl: "/assets/wheel.png",
      },
      prizes: [
        {
          prizeId: "fn-lot-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/miss.png",
          weight: 100,
        },
      ],
      engineParams: {},
    });

    const store = new InMemoryGameStore({
      activities: [scoreActivity, lotteryActivity],
      now: () => currentNowMs,
      rng: () => {
        const val = rolls[drawSeq] ?? 0.95;
        drawSeq += 1;
        return val;
      },
    });
    const app = await createApiServer({ store, adminApiKey: adminKey });

    try {
      // Admin activity fetch must NOT increment init
      await app.inject({
        method: "GET",
        url: "/api/admin/activities/act-funnel-score",
        headers: adminHeaders,
      });

      const p1 = makeParticipantHeaders({ id: "fn_user_1", name: "用户1" });
      const p2 = makeParticipantHeaders({ id: "fn_user_2", name: "用户2" });
      const p3 = makeParticipantHeaders({ id: "fn_user_3", name: "用户3" });
      const p4 = makeParticipantHeaders({ id: "fn_user_4", name: "用户4" });

      // All 4 participants init scoreActivity
      for (const hdr of [p1, p2, p3, p4]) {
        const initRes = await app.inject({
          method: "GET",
          url: "/api/activities/act-funnel-score/init",
          headers: hdr,
        });
        expect(initRes.statusCode).toBe(200);
      }

      // p1: session -> finish with low score (50 < 100, not eligible)
      const s1 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-score/sessions",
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
        payload: { playToken: s1.playToken, score: 50, durationMs: 5000 },
      });

      // p2: session -> finish (150, eligible) -> draw (win fn-code) -> redeem
      const s2 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-score/sessions",
            headers: p2,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 6000;
      await app.inject({
        method: "POST",
        url: `/api/sessions/${s2.sessionId}/finish`,
        headers: p2,
        payload: { playToken: s2.playToken, score: 150, durationMs: 6000 },
      });
      const d2 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-score/draws",
            headers: p2,
            payload: {
              idempotencyKey: "fn-idem-2",
              sessionId: s2.sessionId,
              playToken: s2.playToken,
            },
          })
        ).json(),
      );
      if (d2.outcome.kind !== "win" || d2.outcome.record.status !== "issued") {
        throw new Error("Expected redeem_code win for p2");
      }
      const verifyRes = await app.inject({
        method: "POST",
        url: "/api/admin/redeem/verify",
        headers: adminHeaders,
        payload: { code: d2.outcome.record.redeemCode, operatorId: "staff-1" },
      });
      expect(verifyRes.statusCode).toBe(200);

      // p3: session -> finish (180, eligible) -> draw (win fn-lead) -> submit lead
      const s3 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-score/sessions",
            headers: p3,
            payload: {},
          })
        ).json(),
      );
      currentNowMs += 6000;
      await app.inject({
        method: "POST",
        url: `/api/sessions/${s3.sessionId}/finish`,
        headers: p3,
        payload: { playToken: s3.playToken, score: 180, durationMs: 6000 },
      });
      const d3 = DrawResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-score/draws",
            headers: p3,
            payload: {
              idempotencyKey: "fn-idem-3",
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
        throw new Error("Expected lead_capture win for p3");
      }
      const leadRes = await app.inject({
        method: "POST",
        url: `/api/prizes/${d3.outcome.record.recordId}/lead`,
        headers: p3,
        payload: { lead: { name: "王小明", phone: "13800138000" } },
      });
      expect(leadRes.statusCode).toBe(200);

      // p4: pure-lottery activity (init -> session -> direct draw miss)
      await app.inject({
        method: "GET",
        url: "/api/activities/act-funnel-lottery/init",
        headers: p4,
      });
      const s4 = CreateSessionResponseSchema.parse(
        (
          await app.inject({
            method: "POST",
            url: "/api/activities/act-funnel-lottery/sessions",
            headers: p4,
            payload: {},
          })
        ).json(),
      );
      await app.inject({
        method: "POST",
        url: "/api/activities/act-funnel-lottery/draws",
        headers: p4,
        payload: {
          idempotencyKey: "fn-idem-4",
          sessionId: s4.sessionId,
          playToken: s4.playToken,
        },
      });

      // Single-activity funnel verification for act-funnel-score
      const scopedRes = await app.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel?activityId=act-funnel-score",
        headers: adminHeaders,
      });
      expect(scopedRes.statusCode).toBe(200);
      const scoped = ActivityAnalyticsFunnelResponseSchema.parse(
        scopedRes.json(),
      );
      expect(scoped.activityId).toBe("act-funnel-score");
      expect(scoped.title).toBe("漏斗测试计分赛");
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
          prizeId: "fn-code",
          name: "核销咖啡券",
          kind: "redeem_code",
          weight: 40,
          totalStock: 10,
          remainingStock: 9,
          wonCount: 1,
          redeemedCount: 1,
        },
        {
          prizeId: "fn-lead",
          name: "留资礼盒",
          kind: "lead_capture",
          weight: 40,
          totalStock: 5,
          remainingStock: 4,
          wonCount: 1,
          redeemedCount: 0,
        },
        {
          prizeId: "fn-miss",
          name: "谢谢参与",
          kind: "none",
          weight: 20,
          totalStock: null,
          remainingStock: null,
          wonCount: 0,
          redeemedCount: 0,
        },
      ]);

      // Global funnel verification (aggregates both activities)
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
      expect(globalFunnel.totalActivities).toBe(2);
      expect(globalFunnel.uniqueParticipants).toBe(4);
      expect(globalFunnel.steps.map((s) => [s.key, s.count])).toEqual([
        ["init", 5],
        ["session", 4],
        ["finished", 4],
        ["eligible", 3],
        ["drawn", 3],
        ["won", 2],
        ["lead_submitted", 1],
        ["redeemed", 1],
      ]);
      expect(globalFunnel.prizeBreakdown.map((p) => p.prizeId)).toEqual([
        "fn-code",
        "fn-lead",
      ]);

      // Removing a previously-won prize keeps it in single-activity prizeBreakdown so sum(wonCount) === steps[won]
      const withoutCodePrize = ActivitySnapshotSchema.parse({
        ...scoreActivity,
        prizes: [scoreActivity.prizes[1], scoreActivity.prizes[2]],
      });
      const removePrizeRes = await app.inject({
        method: "PUT",
        url: "/api/admin/activities/act-funnel-score",
        headers: adminHeaders,
        payload: { activity: withoutCodePrize },
      });
      expect(removePrizeRes.statusCode).toBe(200);

      const scopedAfterRemove = ActivityAnalyticsFunnelResponseSchema.parse(
        (
          await app.inject({
            method: "GET",
            url: "/api/admin/analytics/funnel?activityId=act-funnel-score",
            headers: adminHeaders,
          })
        ).json(),
      );
      const wonStepCount =
        scopedAfterRemove.steps.find((s) => s.key === "won")?.count ?? 0;
      const breakdownWonSum = scopedAfterRemove.prizeBreakdown.reduce(
        (sum, p) => sum + p.wonCount,
        0,
      );
      expect(breakdownWonSum).toBe(wonStepCount);
      expect(
        scopedAfterRemove.prizeBreakdown.find((p) => p.prizeId === "fn-code"),
      ).toEqual({
        prizeId: "fn-code",
        name: "核销咖啡券",
        kind: "redeem_code",
        weight: 0,
        totalStock: null,
        remainingStock: null,
        wonCount: 1,
        redeemedCount: 1,
      });

      // Unknown activityId -> 404, malformed activityId -> 400
      const notFoundFunnel = await app.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel?activityId=act-does-not-exist",
        headers: adminHeaders,
      });
      expect(notFoundFunnel.statusCode).toBe(404);
      expect(ApiErrorSchema.parse(notFoundFunnel.json()).code).toBe("NOT_FOUND");

      const invalidFunnel = await app.inject({
        method: "GET",
        url: "/api/admin/analytics/funnel?activityId=bad%20id%21",
        headers: adminHeaders,
      });
      expect(invalidFunnel.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(invalidFunnel.json()).code).toBe(
        "BAD_REQUEST",
      );
    } finally {
      await app.close();
    }
  });
});
