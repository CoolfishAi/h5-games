import { describe, expect, it } from "vitest";
import {
  ActivityAnalyticsFunnelResponseSchema,
  ActivityInitResponseSchema,
  ActivityListResponseSchema,
  ActivitySnapshotSchema,
  ActivitySummarySchema,
  AdminActivityResponseSchema,
  AdminGetActivityResponseSchema,
  AdminUpsertActivityRequestSchema,
  AnalyticsFunnelStepKeySchema,
  ApiErrorCodeSchema,
  ApiErrorSchema,
  CreateSessionResponseSchema,
  DrawRequestSchema,
  DrawResponseSchema,
  EditorPreviewMessageSchema,
  FinishSessionRequestSchema,
  FinishSessionResponseSchema,
  GameEngineManifestSchema,
  HostEnvSchema,
  LeaderboardResponseSchema,
  LeadInfoSchema,
  MyPrizesResponseSchema,
  PrizeConfigSchema,
  PrizeRecordSchema,
  SubmitLeadRequestSchema,
  SubmitLeadResponseSchema,
  VerifyRedeemRequestSchema,
  VerifyRedeemResponseSchema,
  isActivityId,
  isEngineId,
  isIdempotencyKey,
  isParticipantId,
  isPlayToken,
  isPrizeId,
  isPrizeRecordId,
  isRedeemCode,
  isSessionId,
  normalizeRedeemCode,
  parseActivityId,
  parseEngineId,
  parseIdempotencyKey,
  parseParticipantId,
  parsePlayToken,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  parseSessionId,
  validateRequiredLeadFields,
  type ActivityId,
  type PrizeId,
} from "../src/index.js";

const ISO_START = "2026-05-01T00:00:00.000Z";
const ISO_END = "2026-06-01T00:00:00.000Z";
const ISO_NOW = "2026-05-10T08:30:00.000Z";

function makeValidSnapshotInput() {
  return {
    activityId: "spring-wheel-2026",
    title: "春日幸运大转盘",
    subtitle: "每日 3 次机会赢好礼",
    engineId: "wheel-lottery",
    status: "active",
    startsAt: ISO_START,
    endsAt: ISO_END,
    skin: {
      themePrimary: "#E63946",
      bgImage: "/assets/spring-bg.png",
    },
    rules: {
      maxPlaysPerDay: 3,
      rulesText: ["每人每天可参与 3 次", "中奖后请及时核销或提交领奖信息"],
    },
    share: {
      title: "快来抽大奖",
      description: "春日限定活动火热进行中",
      imageUrl: "https://cdn.example.com/share.png",
    },
    prizes: [
      {
        kind: "none",
        prizeId: "prize-thanks",
        name: "谢谢参与",
        imageUrl: "/assets/thanks.png",
        weight: 50,
      },
      {
        kind: "redeem_code",
        prizeId: "prize-coffee",
        name: "精品美式兑换券",
        imageUrl: "/assets/coffee.png",
        weight: 30,
        totalStock: 100,
        instructions: "到店向收银员出示兑换码即可核销",
        expiresAt: ISO_END,
      },
      {
        kind: "lead_capture",
        prizeId: "prize-giftbox",
        name: "品牌定制礼盒",
        imageUrl: "/assets/giftbox.png",
        weight: 20,
        totalStock: 10,
        requiredFields: ["name", "phone", "address"],
      },
    ],
  };
}

describe("branded semantic IDs", () => {
  it("parses valid IDs and rejects invalid or untrimmed inputs", () => {
    const activityId = parseActivityId("spring-wheel-2026");
    const sessionId = parseSessionId("sess_01HXYZ");
    const participantId = parseParticipantId("user:10086");
    const prizeId = parsePrizeId("prize-coffee");
    const recordId = parsePrizeRecordId("rec-9901");
    const redeemCode = parseRedeemCode("CF-8X92-K4M1");
    const idempotencyKey = parseIdempotencyKey("idem-12345");
    const engineId = parseEngineId("wheel-lottery");
    const playToken = parsePlayToken("eyJhbGciOiJIUzI1NiJ9.payload.sig_1234");

    expect(isActivityId(activityId)).toBe(true);
    expect(isSessionId(sessionId)).toBe(true);
    expect(isParticipantId(participantId)).toBe(true);
    expect(isPrizeId(prizeId)).toBe(true);
    expect(isPrizeRecordId(recordId)).toBe(true);
    expect(isRedeemCode(redeemCode)).toBe(true);
    expect(isIdempotencyKey(idempotencyKey)).toBe(true);
    expect(isEngineId(engineId)).toBe(true);
    expect(isPlayToken(playToken)).toBe(true);

    expect(isActivityId("")).toBe(false);
    expect(isActivityId(" spring-wheel-2026 ")).toBe(false);
    expect(isActivityId("bad id with spaces")).toBe(false);
    expect(isRedeemCode("ab")).toBe(false);
    expect(isRedeemCode("cf-lowercase")).toBe(false);
    expect(isPlayToken("short")).toBe(false);

    expect(normalizeRedeemCode("  cf-ab12-90  ")).toBe("CF-AB12-90");
  });

  it("prevents mixing different branded IDs at compile time", () => {
    const activityId: ActivityId = parseActivityId("act-1");
    const acceptPrize = (id: PrizeId): string => id;

    // @ts-expect-error ActivityId must not be assignable to PrizeId
    const mismatch = () => acceptPrize(activityId);
    expect(typeof mismatch).toBe("function");
  });
});

describe("domain schemas and lead validation", () => {
  it("validates all supported host environments and rejects unknown ones", () => {
    for (const env of ["wechat", "wecom", "douyin", "company_app", "browser"]) {
      expect(HostEnvSchema.parse(env)).toBe(env);
    }
    expect(HostEnvSchema.safeParse("alipay").success).toBe(false);
  });

  it("validates required lead fields and trims valid values", () => {
    const valid = validateRequiredLeadFields(
      {
        name: "  张三 ",
        phone: " 13800138000 ",
        address: " 上海市徐汇区 ",
      },
      ["name", "phone", "address"],
    );
    expect(valid).toEqual({
      ok: true,
      lead: {
        name: "张三",
        phone: "13800138000",
        address: "上海市徐汇区",
      },
    });

    const missingAndInvalid = validateRequiredLeadFields(
      {
        name: "   ",
        phone: "not-a-phone",
      },
      ["name", "phone", "address"],
    );
    expect(missingAndInvalid).toEqual({
      ok: false,
      issues: [
        { field: "name", reason: "missing" },
        { field: "phone", reason: "invalid_format" },
        { field: "address", reason: "missing" },
      ],
    });

    expect(LeadInfoSchema.safeParse({ phone: "13800138000" }).success).toBe(true);
    expect(LeadInfoSchema.safeParse({ phone: "abc" }).success).toBe(false);
  });

  it("enforces discriminated PrizeConfig variants and rejects illegal shapes", () => {
    const snapshot = ActivitySnapshotSchema.parse(makeValidSnapshotInput());
    expect(snapshot.prizes).toHaveLength(3);

    const emptyLeadFields = PrizeConfigSchema.safeParse({
      kind: "lead_capture",
      prizeId: "p-1",
      name: "礼盒",
      imageUrl: "/assets/box.png",
      weight: 10,
      totalStock: 5,
      requiredFields: [],
    });
    expect(emptyLeadFields.success).toBe(false);

    const xssImageUrl = PrizeConfigSchema.safeParse({
      kind: "none",
      prizeId: "p-none",
      name: "谢谢参与",
      imageUrl: "javascript:alert(1)",
      weight: 10,
    });
    expect(xssImageUrl.success).toBe(false);

    const emptyPrizesSnapshot = ActivitySnapshotSchema.safeParse({
      ...makeValidSnapshotInput(),
      prizes: [],
    });
    expect(emptyPrizesSnapshot.success).toBe(false);
  });

  it("enforces discriminated PrizeRecord lifecycle states", () => {
    const base = {
      recordId: "rec-1",
      activityId: "spring-wheel-2026",
      participantId: "guest-1234",
      prizeId: "prize-coffee",
      prizeName: "美式兑换券",
      prizeImageUrl: "/assets/coffee.png",
      wonAt: ISO_NOW,
    };

    const issued = PrizeRecordSchema.parse({
      ...base,
      status: "issued",
      kind: "redeem_code",
      redeemCode: "CF-1234-ABCD",
      instructions: "到店核销",
      expiresAt: ISO_END,
    });
    expect(issued.status).toBe("issued");

    const pendingLead = PrizeRecordSchema.parse({
      ...base,
      status: "pending_lead",
      kind: "lead_capture",
      requiredFields: ["name", "phone"],
    });
    expect(pendingLead.status).toBe("pending_lead");

    const leadSubmitted = PrizeRecordSchema.parse({
      ...base,
      status: "lead_submitted",
      kind: "lead_capture",
      requiredFields: ["name", "phone"],
      lead: { name: "李四", phone: "13900139000" },
      submittedAt: ISO_NOW,
    });
    expect(leadSubmitted.status).toBe("lead_submitted");

    const redeemed = PrizeRecordSchema.parse({
      ...base,
      status: "redeemed",
      kind: "redeem_code",
      redeemCode: "CF-1234-ABCD",
      redeemedAt: ISO_NOW,
      operatorId: "staff-07",
    });
    expect(redeemed.status).toBe("redeemed");

    // Impossible state: issued record cannot be lead_capture
    expect(
      PrizeRecordSchema.safeParse({
        ...base,
        status: "issued",
        kind: "lead_capture",
        redeemCode: "CF-1234-ABCD",
        instructions: "到店核销",
        expiresAt: ISO_END,
      }).success,
    ).toBe(false);
  });

  it("parses engine manifest, activity summary, and editor preview messages", () => {
    const manifest = GameEngineManifestSchema.parse({
      engineId: "falling-catch",
      name: "接福气",
      version: "1.0.0",
      mode: "score",
      logicalWidth: 750,
      logicalHeight: 1334,
      skinSlots: [
        {
          key: "bgImage",
          label: "背景图",
          type: "image",
          required: false,
          defaultValue: "/assets/bg.png",
        },
      ],
    });
    expect(manifest.engineId).toBe("falling-catch");

    const summary = ActivitySummarySchema.parse({
      activityId: "spring-wheel-2026",
      title: "春日幸运大转盘",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: ISO_START,
      endsAt: ISO_END,
      coverImageUrl: "/assets/cover.png",
      prizeCount: 3,
    });
    expect(summary.prizeCount).toBe(3);

    const skinPatch = EditorPreviewMessageSchema.parse({
      source: "h5-games-editor",
      type: "skin_patch",
      skin: { themePrimary: "#112233" },
    });
    expect(skinPatch.type).toBe("skin_patch");

    expect(
      EditorPreviewMessageSchema.safeParse({
        source: "unknown-extension",
        type: "skin_patch",
        skin: {},
      }).success,
    ).toBe(false);
  });
});

describe("HTTP API contract schemas", () => {
  it("parses complete request/response contracts across all Phase 1 endpoints", () => {
    const snapshot = makeValidSnapshotInput();

    const listResp = ActivityListResponseSchema.parse({
      activities: [
        {
          activityId: snapshot.activityId,
          title: snapshot.title,
          engineId: snapshot.engineId,
          status: snapshot.status,
          startsAt: snapshot.startsAt,
          endsAt: snapshot.endsAt,
          coverImageUrl: "/assets/cover.png",
          prizeCount: 3,
        },
      ],
    });
    expect(listResp.activities).toHaveLength(1);

    const initResp = ActivityInitResponseSchema.parse({
      activity: snapshot,
      participant: {
        participantId: "guest-abcd",
        displayName: "游客 ABCD",
        hostEnv: "wechat",
      },
      quota: {
        remainingPlaysToday: 3,
        maxPlaysPerDay: 3,
        totalPlaysUsed: 0,
      },
      prizeInventory: [
        { prizeId: "prize-thanks", remainingStock: null },
        { prizeId: "prize-coffee", remainingStock: 88 },
      ],
      serverTime: ISO_NOW,
    });
    expect(initResp.quota.remainingPlaysToday).toBe(3);

    const sessionResp = CreateSessionResponseSchema.parse({
      sessionId: "sess-1",
      activityId: "spring-wheel-2026",
      playToken: "tok_1234567890abcdef",
      issuedAt: ISO_NOW,
      expiresAt: ISO_END,
      remainingPlaysToday: 2,
    });
    expect(sessionResp.sessionId).toBe("sess-1");

    const finishReq = FinishSessionRequestSchema.parse({
      playToken: "tok_1234567890abcdef",
      score: 420,
      durationMs: 30000,
      metrics: { caughtGood: 25, hitBomb: 1 },
    });
    expect(finishReq.score).toBe(420);

    const finishResp = FinishSessionResponseSchema.parse({
      sessionId: "sess-1",
      acceptedScore: 420,
      bestScore: 500,
      rank: 3,
      eligibleForDraw: true,
    });
    expect(finishResp.eligibleForDraw).toBe(true);

    const drawReq = DrawRequestSchema.parse({
      idempotencyKey: "draw-key-001",
      sessionId: "sess-1",
      playToken: "tok_1234567890abcdef",
    });
    expect(drawReq.idempotencyKey).toBe("draw-key-001");

    const drawWinResp = DrawResponseSchema.parse({
      drawId: "draw-001",
      idempotencyKey: "draw-key-001",
      replayed: false,
      remainingPlaysToday: 2,
      outcome: {
        kind: "win",
        record: {
          recordId: "rec-001",
          activityId: "spring-wheel-2026",
          participantId: "guest-abcd",
          prizeId: "prize-coffee",
          prizeName: "精品美式兑换券",
          prizeImageUrl: "/assets/coffee.png",
          wonAt: ISO_NOW,
          status: "issued",
          kind: "redeem_code",
          redeemCode: "CF-8899-ABCD",
          instructions: "到店核销",
          expiresAt: ISO_END,
        },
      },
    });
    expect(drawWinResp.outcome.kind).toBe("win");

    const drawMissResp = DrawResponseSchema.parse({
      drawId: "draw-002",
      idempotencyKey: "draw-key-002",
      replayed: true,
      remainingPlaysToday: 1,
      outcome: {
        kind: "miss",
        prizeId: "prize-thanks",
        prizeName: "谢谢参与",
        message: "差一点就中奖啦，再试一次吧",
      },
    });
    expect(drawMissResp.outcome.kind).toBe("miss");

    const leaderboardResp = LeaderboardResponseSchema.parse({
      activityId: "spring-wheel-2026",
      entries: [
        {
          rank: 1,
          participantId: "guest-abcd",
          displayName: "游客 ABCD",
          score: 500,
          achievedAt: ISO_NOW,
        },
      ],
      self: {
        rank: 1,
        participantId: "guest-abcd",
        displayName: "游客 ABCD",
        score: 500,
        achievedAt: ISO_NOW,
      },
    });
    expect(leaderboardResp.entries[0]?.rank).toBe(1);

    const myPrizesResp = MyPrizesResponseSchema.parse({
      activityId: "spring-wheel-2026",
      records: [],
    });
    expect(myPrizesResp.records).toEqual([]);

    const submitLeadReq = SubmitLeadRequestSchema.parse({
      lead: { name: "王五", phone: "13800138000" },
    });
    expect(submitLeadReq.lead.name).toBe("王五");

    const submitLeadResp = SubmitLeadResponseSchema.parse({
      record: {
        recordId: "rec-002",
        activityId: "spring-wheel-2026",
        participantId: "guest-abcd",
        prizeId: "prize-giftbox",
        prizeName: "品牌定制礼盒",
        prizeImageUrl: "/assets/giftbox.png",
        wonAt: ISO_NOW,
        status: "lead_submitted",
        kind: "lead_capture",
        requiredFields: ["name", "phone"],
        lead: { name: "王五", phone: "13800138000" },
        submittedAt: ISO_NOW,
      },
    });
    expect(submitLeadResp.record.status).toBe("lead_submitted");

    const verifyReq = VerifyRedeemRequestSchema.parse({
      code: "  cf-8899-abcd ",
      operatorId: "cashier-01",
    });
    expect(verifyReq.code).toBe("CF-8899-ABCD");

    const verifyResp = VerifyRedeemResponseSchema.parse({
      verified: true,
      record: {
        recordId: "rec-001",
        activityId: "spring-wheel-2026",
        participantId: "guest-abcd",
        prizeId: "prize-coffee",
        prizeName: "精品美式兑换券",
        prizeImageUrl: "/assets/coffee.png",
        wonAt: ISO_NOW,
        status: "redeemed",
        kind: "redeem_code",
        redeemCode: "CF-8899-ABCD",
        redeemedAt: ISO_NOW,
        operatorId: "cashier-01",
      },
    });
    expect(verifyResp.verified).toBe(true);

    const apiError = ApiErrorSchema.parse({
      code: "REDEEM_CODE_ALREADY_REDEEMED",
      message: "该兑换码已核销",
      details: { redeemCode: "CF-8899-ABCD" },
    });
    expect(apiError.code).toBe("REDEEM_CODE_ALREADY_REDEEMED");

    expect(ApiErrorCodeSchema.parse("CONFLICT")).toBe("CONFLICT");

    const upsertReq = AdminUpsertActivityRequestSchema.parse({
      activity: snapshot,
    });
    expect(upsertReq.activity.activityId).toBe("spring-wheel-2026");

    const upsertResp = AdminActivityResponseSchema.parse({
      activity: snapshot,
      created: true,
    });
    expect(upsertResp.created).toBe(true);

    const adminGetResp = AdminGetActivityResponseSchema.parse({
      activity: snapshot,
      prizeInventory: [
        { prizeId: "prize-thanks", remainingStock: null },
        { prizeId: "prize-coffee", remainingStock: 88 },
        { prizeId: "prize-giftbox", remainingStock: 10 },
      ],
    });
    expect(adminGetResp.prizeInventory).toHaveLength(3);

    const funnelResp = ActivityAnalyticsFunnelResponseSchema.parse({
      activityId: "spring-wheel-2026",
      title: "春日幸运大转盘",
      totalActivities: 1,
      uniqueParticipants: 12,
      steps: [
        { key: "init", label: "浏览初始化", count: 20, rateFromInit: 1 },
        { key: "session", label: "开始参与", count: 15, rateFromInit: 0.75 },
        { key: "finished", label: "完成挑战", count: 12, rateFromInit: 0.6 },
        { key: "eligible", label: "达标可抽", count: 10, rateFromInit: 0.5 },
        { key: "drawn", label: "发起抽奖", count: 10, rateFromInit: 0.5 },
        { key: "won", label: "成功中奖", count: 6, rateFromInit: 0.3 },
        { key: "lead_submitted", label: "提交留资", count: 2, rateFromInit: 0.1 },
        { key: "redeemed", label: "到店核销", count: 3, rateFromInit: 0.15 },
      ],
      prizeBreakdown: [
        {
          prizeId: "prize-coffee",
          name: "精品美式兑换券",
          kind: "redeem_code",
          weight: 30,
          totalStock: 100,
          remainingStock: 96,
          wonCount: 4,
          redeemedCount: 3,
        },
      ],
      generatedAt: ISO_NOW,
    });
    expect(funnelResp.steps).toHaveLength(8);
    expect(AnalyticsFunnelStepKeySchema.safeParse("redeemed").success).toBe(true);
    expect(
      ActivityAnalyticsFunnelResponseSchema.safeParse({
        ...funnelResp,
        steps: [
          { key: "init", label: "浏览初始化", count: 1, rateFromInit: 1.5 },
        ],
      }).success,
    ).toBe(false);
  });
});
