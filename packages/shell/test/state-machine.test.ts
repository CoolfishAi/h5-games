import { describe, expect, it } from "vitest";
import {
  ActivityInitResponseSchema,
  CreateSessionResponseSchema,
  DrawResponseSchema,
  FinishSessionResponseSchema,
  LeadSubmittedPrizeRecordSchema,
  parseActivityId,
  parseEngineId,
  parseIdempotencyKey,
  parseParticipantId,
  parsePrizeId,
  type GameModule,
} from "@h5-games/contract";
import {
  ActivityKitModal,
  ActivityShell,
  GameApiError,
  LeadCaptureForm,
  PrizeResultModal,
  SettledModal,
  buildParticipantHeaders,
  buildSignedParticipantHeaders,
  createGameApiClient,
  createGameRegistry,
  createLazyGameRegistry,
  createInitialShellState,
  shellReducer,
  useActivityController,
} from "../src/index.js";

const ISO_START = "2026-05-01T00:00:00.000Z";
const ISO_END = "2026-06-01T00:00:00.000Z";
const ISO_NOW = "2026-05-10T08:00:00.000Z";

function makeInitResponse(engineId: "wheel-lottery" | "falling-catch") {
  return ActivityInitResponseSchema.parse({
    activity: {
      activityId:
        engineId === "wheel-lottery" ? "act-spring-wheel" : "act-redpacket-rain",
      title: engineId === "wheel-lottery" ? "新春大转盘" : "天降红包雨",
      subtitle: "每日 3 次机会",
      engineId,
      status: "active",
      startsAt: ISO_START,
      endsAt: ISO_END,
      skin: {
        themePrimary: "#D62828",
        themeBgTop: "#780000",
      },
      rules: {
        maxPlaysPerDay: 3,
        minScoreToDraw: engineId === "falling-catch" ? 100 : undefined,
        gameDurationSec: engineId === "falling-catch" ? 20 : undefined,
        rulesText: ["每人每天 3 次机会"],
      },
      share: {
        title: "快来玩",
        description: "赢好礼",
        imageUrl: "/assets/share.png",
      },
      prizes: [
        {
          kind: "none",
          prizeId: "prize-thanks",
          name: "谢谢参与",
          imageUrl: "/assets/thanks.png",
          weight: 40,
        },
        {
          kind: "lead_capture",
          prizeId: "prize-giftbox",
          name: "定制礼盒",
          imageUrl: "/assets/giftbox.png",
          weight: 20,
          totalStock: 10,
          requiredFields: ["name", "phone", "address"],
        },
        {
          kind: "redeem_code",
          prizeId: "prize-coffee",
          name: "精品美式兑换券",
          imageUrl: "/assets/coffee.png",
          weight: 40,
          totalStock: 50,
          instructions: "到店核销",
          expiresAt: ISO_END,
        },
      ],
    },
    participant: {
      participantId: "guest-1001",
      displayName: "游客 1001",
      hostEnv: "browser",
    },
    quota: {
      remainingPlaysToday: 3,
      maxPlaysPerDay: 3,
      totalPlaysUsed: 0,
    },
    prizeInventory: [
      { prizeId: "prize-thanks", remainingStock: null },
      { prizeId: "prize-giftbox", remainingStock: 10 },
      { prizeId: "prize-coffee", remainingStock: 50 },
    ],
    serverTime: ISO_NOW,
  });
}

describe("shellReducer discriminated state machine", () => {
  it("runs the full pure-lottery lifecycle (loading -> ready -> drawing -> reveal -> prize_result -> lead_submitted -> ready)", () => {
    const activityId = parseActivityId("act-spring-wheel");
    let state = createInitialShellState(activityId);
    expect(state.kind).toBe("loading");

    state = shellReducer(state, {
      type: "init_success",
      init: makeInitResponse("wheel-lottery"),
    });
    expect(state.kind).toBe("ready");

    const session = CreateSessionResponseSchema.parse({
      sessionId: "sess-1",
      activityId: "act-spring-wheel",
      playToken: "token_1234567890",
      issuedAt: ISO_NOW,
      expiresAt: ISO_END,
      remainingPlaysToday: 2,
    });

    state = shellReducer(state, {
      type: "draw_started",
      session,
      idempotencyKey: parseIdempotencyKey("wheel-001"),
    });
    expect(state.kind).toBe("drawing");
    if (state.kind !== "drawing") {
      throw new Error("Expected drawing state");
    }
    expect(state.pendingOutcome).toBeNull();
    expect(state.data.quota.remainingPlaysToday).toBe(2);

    // Premature reveal_completed before draw resolves is ignored
    const ignored = shellReducer(state, { type: "reveal_completed" });
    expect(ignored.kind).toBe("drawing");

    const draw = DrawResponseSchema.parse({
      drawId: "draw-1",
      idempotencyKey: "wheel-001",
      replayed: false,
      remainingPlaysToday: 2,
      outcome: {
        kind: "win",
        record: {
          recordId: "rec-1",
          activityId: "act-spring-wheel",
          participantId: "guest-1001",
          prizeId: "prize-giftbox",
          prizeName: "定制礼盒",
          prizeImageUrl: "/assets/giftbox.png",
          wonAt: ISO_NOW,
          status: "pending_lead",
          kind: "lead_capture",
          requiredFields: ["name", "phone", "address"],
        },
      },
    });

    state = shellReducer(state, {
      type: "draw_resolved",
      draw,
      awaitReveal: true,
    });
    expect(state.kind).toBe("drawing");
    if (state.kind !== "drawing") {
      throw new Error("Expected drawing state awaiting reveal");
    }
    expect(state.pendingOutcome).toEqual(draw);

    // Stock decremented immediately for non-replayed win
    const giftStock = state.data.prizeInventory.find(
      (item) => item.prizeId === parsePrizeId("prize-giftbox"),
    );
    expect(giftStock?.remainingStock).toBe(9);

    // Wheel emits reveal_complete -> transitions to prize_result
    state = shellReducer(state, { type: "reveal_completed" });
    expect(state.kind).toBe("prize_result");

    // Lead submission updates the prize record inside prize_result
    const submittedRecord = LeadSubmittedPrizeRecordSchema.parse({
      recordId: "rec-1",
      activityId: "act-spring-wheel",
      participantId: "guest-1001",
      prizeId: "prize-giftbox",
      prizeName: "定制礼盒",
      prizeImageUrl: "/assets/giftbox.png",
      wonAt: ISO_NOW,
      status: "lead_submitted",
      kind: "lead_capture",
      requiredFields: ["name", "phone", "address"],
      lead: {
        name: "张三",
        phone: "13800138000",
        address: "上海市徐汇区",
      },
      submittedAt: ISO_NOW,
    });

    state = shellReducer(state, {
      type: "lead_submitted",
      record: submittedRecord,
    });
    expect(state.kind).toBe("prize_result");
    if (state.kind !== "prize_result" || state.draw.outcome.kind !== "win") {
      throw new Error("Expected winning prize_result");
    }
    expect(state.draw.outcome.record.status).toBe("lead_submitted");

    // Dismissing returns to ready
    state = shellReducer(state, { type: "back_to_ready" });
    expect(state.kind).toBe("ready");
  });

  it("runs the full score-game lifecycle (ready -> playing -> settling -> settled -> drawing -> prize_result)", () => {
    let state = createInitialShellState(parseActivityId("act-redpacket-rain"));
    state = shellReducer(state, {
      type: "init_success",
      init: makeInitResponse("falling-catch"),
    });
    expect(state.kind).toBe("ready");

    const session = CreateSessionResponseSchema.parse({
      sessionId: "sess-score-1",
      activityId: "act-redpacket-rain",
      playToken: "tok_score_12345678",
      issuedAt: ISO_NOW,
      expiresAt: ISO_END,
      remainingPlaysToday: 2,
    });

    state = shellReducer(state, { type: "session_started", session });
    expect(state.kind).toBe("playing");

    state = shellReducer(state, { type: "game_score", score: 145, combo: 4 });
    state = shellReducer(state, { type: "game_progress", remainingMs: 8500 });
    if (state.kind !== "playing") {
      throw new Error("Expected playing state");
    }
    expect(state.data.score).toBe(145);
    expect(state.data.combo).toBe(4);
    expect(state.data.remainingMs).toBe(8500);

    state = shellReducer(state, {
      type: "game_finished",
      score: 180,
      durationMs: 20000,
    });
    expect(state.kind).toBe("settling");

    const finishResult = FinishSessionResponseSchema.parse({
      sessionId: "sess-score-1",
      acceptedScore: 180,
      bestScore: 180,
      rank: 2,
      eligibleForDraw: true,
    });

    state = shellReducer(state, {
      type: "settle_success",
      result: finishResult,
    });
    expect(state.kind).toBe("settled");

    state = shellReducer(state, {
      type: "draw_started",
      session,
      idempotencyKey: parseIdempotencyKey("score-draw-1"),
    });
    expect(state.kind).toBe("drawing");

    const draw = DrawResponseSchema.parse({
      drawId: "draw-2",
      idempotencyKey: "score-draw-1",
      replayed: false,
      remainingPlaysToday: 2,
      outcome: {
        kind: "win",
        record: {
          recordId: "rec-2",
          activityId: "act-redpacket-rain",
          participantId: "guest-1001",
          prizeId: "prize-coffee",
          prizeName: "精品美式兑换券",
          prizeImageUrl: "/assets/coffee.png",
          wonAt: ISO_NOW,
          status: "issued",
          kind: "redeem_code",
          redeemCode: "CF-9922-ABCD",
          instructions: "到店核销",
          expiresAt: ISO_END,
        },
      },
    });

    state = shellReducer(state, {
      type: "draw_resolved",
      draw,
      awaitReveal: false,
    });
    expect(state.kind).toBe("prize_result");
  });

  it("supports live skin patches, mute toggles, invalid transition guards, and error recovery", () => {
    let state = createInitialShellState(parseActivityId("act-spring-wheel"));
    state = shellReducer(state, {
      type: "init_success",
      init: makeInitResponse("wheel-lottery"),
    });

    // Invalid transition from ready is ignored
    expect(
      shellReducer(state, {
        type: "game_finished",
        score: 99,
        durationMs: 1000,
      }),
    ).toBe(state);

    // Live skin patch merges without altering state phase
    state = shellReducer(state, {
      type: "apply_skin_patch",
      skin: { themePrimary: "#1E40AF", centerButtonText: "测试换皮" },
    });
    expect(state.kind).toBe("ready");
    if (state.kind !== "ready") {
      throw new Error("Expected ready state");
    }
    expect(state.data.activity.skin.themePrimary).toBe("#1E40AF");
    expect(state.data.activity.skin.centerButtonText).toBe("测试换皮");
    expect(state.data.activity.skin.themeBgTop).toBe("#780000");

    // Toggle mute
    state = shellReducer(state, { type: "toggle_mute" });
    if (state.kind !== "ready") {
      throw new Error("Expected ready state");
    }
    expect(state.data.muted).toBe(true);

    // Recoverable operation failure preserves previousData
    state = shellReducer(state, {
      type: "operation_failed",
      message: "今日次数不足",
      code: "NO_PLAYS_LEFT",
      recoverable: true,
    });
    expect(state.kind).toBe("error");
    if (state.kind !== "error") {
      throw new Error("Expected error state");
    }
    expect(state.previousData).not.toBeNull();

    state = shellReducer(state, { type: "back_to_ready" });
    expect(state.kind).toBe("ready");
  });
});

describe("API client headers, boundary validation, and registry", () => {
  it("builds participant headers for guest and token auth modes", () => {
    const guestHeaders = buildParticipantHeaders(
      { env: "browser" },
      {
        kind: "guest",
        participantId: parseParticipantId("guest-abc1"),
        displayName: "游客 ABC1",
      },
    );
    expect(guestHeaders).toEqual({
      "x-host-env": "browser",
      "x-participant-id": "guest-abc1",
      "x-participant-name": encodeURIComponent("游客 ABC1"),
    });

    const tokenHeaders = buildParticipantHeaders(
      { env: "company_app" },
      {
        kind: "token",
        token: "jwt-secret-token",
        channel: "company_app",
      },
    );
    expect(tokenHeaders.authorization).toBe("Bearer jwt-secret-token");
    expect(tokenHeaders["x-host-env"]).toBe("company_app");
    expect(tokenHeaders["x-participant-id"]).toBe("company_app-user");

    const signedHeaders = buildSignedParticipantHeaders(
      { env: "wechat" },
      "h5p.eyJ2IjoxfQ.signature12345678",
    );
    expect(signedHeaders).toEqual({
      "x-host-env": "wechat",
      authorization: "Bearer h5p.eyJ2IjoxfQ.signature12345678",
    });
  });

  it("issues signed guest sessions via POST /api/auth/guest without re-entering getHeaders", async () => {
    let getHeadersCalls = 0;
    const seenUrls: string[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      seenUrls.push(`${init?.method ?? "GET"} ${url}`);
      return new Response(
        JSON.stringify({
          token: "h5p.eyJ2IjoxLCJwaWQiOiJndWVzdF8xMjM0NTY3ODkwYWIifQ.sig_1234567890",
          participant: {
            participantId: "guest_1234567890ab",
            displayName: "签名测试游客",
            hostEnv: "wechat",
          },
          expiresAt: ISO_END,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const client = createGameApiClient({
      baseUrl: "http://127.0.0.1:3100",
      getHeaders: () => {
        getHeadersCalls += 1;
        return { "x-host-env": "wechat" };
      },
      fetchImpl: fakeFetch,
    });

    const issued = await client.issueGuestSession({
      hostEnv: "wechat",
      displayName: "签名测试游客",
    });
    expect(getHeadersCalls).toBe(0);
    expect(seenUrls).toEqual(["POST http://127.0.0.1:3100/api/auth/guest"]);
    expect(issued.token.startsWith("h5p.")).toBe(true);
    expect(issued.participant.participantId).toBe("guest_1234567890ab");
  });

  it("parses valid API payloads and throws typed GameApiError on server errors", async () => {
    const seenHeaders: Record<string, string>[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const hdrs = new Headers(init?.headers);
      const record: Record<string, string> = {};
      hdrs.forEach((value, key) => {
        record[key] = value;
      });
      seenHeaders.push(record);

      if (url.endsWith("/api/activities")) {
        return new Response(
          JSON.stringify({
            activities: [
              {
                activityId: "act-spring-wheel",
                title: "新春大转盘",
                engineId: "wheel-lottery",
                status: "active",
                startsAt: ISO_START,
                endsAt: ISO_END,
                coverImageUrl: "/assets/cover.png",
                prizeCount: 3,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          code: "REDEEM_CODE_ALREADY_REDEEMED",
          message: "该兑换码已核销",
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      );
    };

    const client = createGameApiClient({
      baseUrl: "http://127.0.0.1:3100",
      getHeaders: () => ({
        "x-host-env": "wechat",
        "x-participant-id": "guest-99",
        "x-participant-name": encodeURIComponent("测试用户"),
      }),
      fetchImpl: fakeFetch,
    });

    const list = await client.listActivities();
    expect(list.activities).toHaveLength(1);
    expect(seenHeaders[0]?.["x-host-env"]).toBe("wechat");
    expect(seenHeaders[0]?.["x-participant-id"]).toBe("guest-99");

    await expect(
      client.verifyRedeem(
        {
          code: "cf-1234-abcd",
          operatorId: "staff-01",
        },
        { adminKey: "test-admin-key-123" },
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "REDEEM_CODE_ALREADY_REDEEMED",
    });
    expect(seenHeaders[1]?.["x-admin-key"]).toBe("test-admin-key-123");

    try {
      await client.verifyRedeem({
        code: "CF-1234-ABCD",
        operatorId: "staff-01",
      });
    } catch (err) {
      expect(err).toBeInstanceOf(GameApiError);
    }
  });

  it("supports admin activity CRUD (GET/POST/PUT) and analytics funnel queries with x-admin-key and never forwards participant auth headers", async () => {
    const calls: {
      method: string;
      url: string;
      adminKey: string | null;
      authorization: string | null;
      participantId: string | null;
    }[] = [];
    let getHeadersCalls = 0;
    const sampleActivity = makeInitResponse("wheel-lottery").activity;

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      const hdrs = new Headers(init?.headers);
      calls.push({
        method,
        url,
        adminKey: hdrs.get("x-admin-key"),
        authorization: hdrs.get("authorization"),
        participantId: hdrs.get("x-participant-id"),
      });

      if (method === "POST" && url.endsWith("/api/admin/redeem/verify")) {
        return new Response(
          JSON.stringify({
            verified: true,
            record: {
              recordId: "rec-9",
              activityId: "act-spring-wheel",
              participantId: "guest-1001",
              prizeId: "prize-coffee",
              prizeName: "精品美式兑换券",
              prizeImageUrl: "/assets/coffee.png",
              wonAt: ISO_NOW,
              status: "redeemed",
              kind: "redeem_code",
              redeemCode: "CF-1234-ABCD",
              redeemedAt: ISO_NOW,
              operatorId: "staff-01",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "GET" && url.includes("/api/admin/activities/")) {
        return new Response(
          JSON.stringify({
            activity: sampleActivity,
            prizeInventory: [
              { prizeId: "prize-thanks", remainingStock: null },
              { prizeId: "prize-giftbox", remainingStock: 10 },
              { prizeId: "prize-coffee", remainingStock: 50 },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "POST" && url.endsWith("/api/admin/activities")) {
        return new Response(
          JSON.stringify({ activity: sampleActivity, created: true }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "PUT" && url.includes("/api/admin/activities/")) {
        return new Response(
          JSON.stringify({ activity: sampleActivity, created: false }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "GET" && url.includes("/api/admin/analytics/funnel")) {
        return new Response(
          JSON.stringify({
            activityId: url.includes("activityId=")
              ? "act-spring-wheel"
              : null,
            title: url.includes("activityId=") ? "新春大转盘" : "全部活动汇总",
            totalActivities: 1,
            uniqueParticipants: 3,
            steps: [
              { key: "init", label: "浏览初始化", count: 4, rateFromInit: 1 },
            ],
            prizeBreakdown: [],
            generatedAt: ISO_NOW,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ code: "CONFLICT", message: "Already exists" }),
        { status: 409, headers: { "content-type": "application/json" } },
      );
    };

    const client = createGameApiClient({
      baseUrl: "http://127.0.0.1:3100",
      getHeaders: () => {
        getHeadersCalls += 1;
        return {
          "x-host-env": "browser",
          "x-participant-id": "guest-secret",
          authorization: "Bearer h5p.signed.participant.token",
        };
      },
      fetchImpl: fakeFetch,
    });

    const actId = parseActivityId("act-spring-wheel");
    const fetched = await client.getAdminActivity(actId, {
      adminKey: "adm-key-1",
    });
    expect(fetched.activity.activityId).toBe(actId);

    const created = await client.createAdminActivity(
      { activity: sampleActivity },
      { adminKey: "adm-key-2" },
    );
    expect(created.created).toBe(true);

    const updated = await client.updateAdminActivity(
      actId,
      { activity: sampleActivity },
      { adminKey: "adm-key-3" },
    );
    expect(updated.created).toBe(false);

    const globalFunnel = await client.getAnalyticsFunnel(null, {
      adminKey: "adm-key-4",
    });
    expect(globalFunnel.activityId).toBeNull();

    const scopedFunnel = await client.getAnalyticsFunnel(actId);
    expect(scopedFunnel.activityId).toBe(actId);

    const verified = await client.verifyRedeem({
      code: "CF-1234-ABCD",
      operatorId: "staff-01",
    });
    expect(verified.verified).toBe(true);

    expect(getHeadersCalls).toBe(0);
    expect(calls).toEqual([
      {
        method: "GET",
        url: "http://127.0.0.1:3100/api/admin/activities/act-spring-wheel",
        adminKey: "adm-key-1",
        authorization: null,
        participantId: null,
      },
      {
        method: "POST",
        url: "http://127.0.0.1:3100/api/admin/activities",
        adminKey: "adm-key-2",
        authorization: null,
        participantId: null,
      },
      {
        method: "PUT",
        url: "http://127.0.0.1:3100/api/admin/activities/act-spring-wheel",
        adminKey: "adm-key-3",
        authorization: null,
        participantId: null,
      },
      {
        method: "GET",
        url: "http://127.0.0.1:3100/api/admin/analytics/funnel",
        adminKey: "adm-key-4",
        authorization: null,
        participantId: null,
      },
      {
        method: "GET",
        url: "http://127.0.0.1:3100/api/admin/analytics/funnel?activityId=act-spring-wheel",
        adminKey: null,
        authorization: null,
        participantId: null,
      },
      {
        method: "POST",
        url: "http://127.0.0.1:3100/api/admin/redeem/verify",
        adminKey: null,
        authorization: null,
        participantId: null,
      },
    ]);
  });

  it("registers and resolves GameModule by branded EngineId", () => {
    const engineId = parseEngineId("wheel-lottery");
    const stubModule: GameModule = {
      manifest: {
        engineId,
        name: "Stub Wheel",
        version: "1.0.0",
        mode: "lottery",
        logicalWidth: 750,
        logicalHeight: 750,
        skinSlots: [],
      },
      mount() {
        return {
          start() {},
          pause() {},
          resume() {},
          reset() {},
          setMuted() {},
          applySkin() {},
          dispatch() {},
          destroy() {},
        };
      },
    };

    const registry = createGameRegistry([stubModule]);
    expect(registry.has(engineId)).toBe(true);
    expect(registry.get(engineId)).toBe(stubModule);
    expect(registry.getManifest(engineId)).toBe(stubModule.manifest);
    expect(registry.list()).toHaveLength(1);
    expect(registry.listManifests()).toEqual([stubModule.manifest]);
  });

  it("deduplicates concurrent lazy engine loads and caches resolved GameModule", async () => {
    const engineId = parseEngineId("wheel-lottery");
    let loadCalls = 0;
    const stubManifest = {
      engineId,
      name: "Lazy Wheel",
      version: "1.0.0",
      mode: "lottery" as const,
      logicalWidth: 750,
      logicalHeight: 750,
      skinSlots: [],
    };
    const stubModule: GameModule = {
      manifest: stubManifest,
      mount() {
        return {
          start() {},
          pause() {},
          resume() {},
          reset() {},
          setMuted() {},
          applySkin() {},
          dispatch() {},
          destroy() {},
        };
      },
    };

    const lazyRegistry = createLazyGameRegistry([
      {
        engineId,
        manifest: stubManifest,
        load: async () => {
          loadCalls += 1;
          await Promise.resolve();
          return stubModule;
        },
      },
    ]);

    expect(lazyRegistry.has(engineId)).toBe(true);
    expect(lazyRegistry.get(engineId)).toBeUndefined();
    expect(lazyRegistry.getManifest(engineId)).toBe(stubManifest);
    expect(lazyRegistry.listEngineIds()).toEqual([engineId]);

    const [first, second] = await Promise.all([
      lazyRegistry.resolve(engineId),
      lazyRegistry.resolve(engineId),
    ]);
    expect(first).toBe(stubModule);
    expect(second).toBe(stubModule);
    expect(loadCalls).toBe(1);
    expect(lazyRegistry.get(engineId)).toBe(stubModule);
  });

  it("lazily resolves and caches manifests via loadManifest without eager imports", async () => {
    const engineId = parseEngineId("prop-tap-lottery");
    let manifestCalls = 0;
    const stubManifest = {
      engineId,
      name: "Lazy Manifest Only",
      version: "1.0.0",
      mode: "lottery" as const,
      logicalWidth: 390,
      logicalHeight: 520,
      skinSlots: [],
    };
    const lazyRegistry = createLazyGameRegistry([
      {
        engineId,
        loadManifest: async () => {
          manifestCalls += 1;
          await Promise.resolve();
          return stubManifest;
        },
        load: async () => {
          throw new Error("should not load full module");
        },
      },
    ]);

    expect(lazyRegistry.listEngineIds()).toEqual([engineId]);
    expect(lazyRegistry.getManifest(engineId)).toBeUndefined();

    const [m1, m2] = await Promise.all([
      lazyRegistry.resolveManifest(engineId),
      lazyRegistry.resolveManifest(engineId),
    ]);
    expect(m1).toBe(stubManifest);
    expect(m2).toBe(stubManifest);
    expect(manifestCalls).toBe(1);
    expect(lazyRegistry.getManifest(engineId)).toBe(stubManifest);
  });

  it("exports useActivityController and shared modal components for custom game routes", () => {
    expect(typeof useActivityController).toBe("function");
    expect(typeof ActivityShell).toBe("function");
    expect(typeof ActivityKitModal).toBe("function");
    expect(typeof PrizeResultModal).toBe("function");
    expect(typeof SettledModal).toBe("function");
    expect(typeof LeadCaptureForm).toBe("function");
  });
});
