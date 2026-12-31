import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ActivityAnalyticsFunnelResponseSchema,
  ActivitySnapshotSchema,
  ActivitySummarySchema,
  parseActivityId,
  type ActivityAnalyticsFunnelResponse,
  type ActivitySnapshot,
  type ActivitySummary,
} from "@h5-games/contract";
import type { GameApiClient } from "@h5-games/shell";
import {
  ActivityEditorDesk,
  addPrizeToDraft,
  calculatePrizeProbabilities,
  createCloneDraft,
  createDraftFromSummary,
  removePrizeFromDraft,
  snapshotToEditorDraft,
  submitActivityEditorDraft,
  validateAndBuildActivitySnapshot,
} from "../src/components/ActivityEditorDesk.js";
import {
  AnalyticsDashboard,
  buildFunnelStageVisuals,
  computeAnalyticsKpis,
  fetchAnalyticsFunnelReport,
} from "../src/components/AnalyticsDashboard.js";
import {
  QR_POSTER_HEIGHT,
  QR_POSTER_WIDTH,
  QrPosterModal,
  drawQrPosterCanvas,
} from "../src/components/QrPosterModal.js";

function makeSummary(activityId = "act-spring-wheel"): ActivitySummary {
  return ActivitySummarySchema.parse({
    activityId,
    engineId: "wheel-lottery",
    title: "新春大转盘 · 赢咖啡券",
    subtitle: "每日 5 次机会，100% 服务端权威发奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    coverImageUrl: "/assets/saas/cover-spring-wheel.jpg",
    prizeCount: 3,
  });
}

function makeFunnelFixture(): ActivityAnalyticsFunnelResponse {
  return ActivityAnalyticsFunnelResponseSchema.parse({
    activityId: "act-spring-wheel",
    title: "新春大转盘 · 赢咖啡券",
    totalActivities: 1,
    uniqueParticipants: 120,
    steps: [
      { key: "init", label: "浏览初始化", count: 200, rateFromInit: 1 },
      { key: "session", label: "开始参与", count: 160, rateFromInit: 0.8 },
      { key: "finished", label: "完成挑战", count: 150, rateFromInit: 0.75 },
      { key: "eligible", label: "达标可抽", count: 140, rateFromInit: 0.7 },
      { key: "drawn", label: "发起抽奖", count: 100, rateFromInit: 0.5 },
      { key: "won", label: "成功中奖", count: 40, rateFromInit: 0.2 },
      { key: "lead_submitted", label: "提交留资", count: 12, rateFromInit: 0.06 },
      { key: "redeemed", label: "到店核销", count: 18, rateFromInit: 0.09 },
    ],
    prizeBreakdown: [
      {
        prizeId: "p-giftbox",
        name: "一等奖 定制礼盒",
        kind: "lead_capture",
        weight: 10,
        totalStock: 20,
        remainingStock: 8,
        wonCount: 12,
        redeemedCount: 0,
      },
      {
        prizeId: "p-coffee",
        name: "二等奖 瑞幸咖啡券",
        kind: "redeem_code",
        weight: 30,
        totalStock: 100,
        remainingStock: 72,
        wonCount: 28,
        redeemedCount: 18,
      },
      {
        prizeId: "p-miss",
        name: "谢谢参与",
        kind: "none",
        weight: 60,
        totalStock: null,
        remainingStock: null,
        wonCount: 0,
        redeemedCount: 0,
      },
    ],
    generatedAt: "2026-06-15T12:00:00+08:00",
  });
}

function makeMockApi(): GameApiClient {
  const getAdminActivity = vi.fn(async (activityId: unknown) => ({
    activity: ActivitySnapshotSchema.parse({
      activityId: String(activityId),
      title: "新春大转盘 · 服务端真配置",
      subtitle: "真实皮肤与引擎参数",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#E11D48",
        accentColor: "#FBBF24",
        themeBgTop: "#7F1D1D",
        themeBgBottom: "#240808",
        centerButtonText: "立即抽奖",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["服务端真实规则"] },
      share: {
        title: "新春大转盘",
        description: "赢好礼",
        imageUrl: "/assets/saas/cover-spring-wheel.jpg",
      },
      prizes: [
        {
          prizeId: "srv-p1",
          name: "服务端咖啡券",
          kind: "redeem_code",
          imageUrl: "/assets/nano-banana/prize-coffee.jpg",
          weight: 40,
          totalStock: 100,
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "srv-miss",
          name: "谢谢参与",
          kind: "none",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 60,
        },
      ],
      engineParams: { spinDurationMs: 4200 },
    }),
    prizeInventory: [
      { prizeId: "srv-p1", remainingStock: 88 },
      { prizeId: "srv-miss", remainingStock: null },
    ],
  }));
  const createAdminActivity = vi.fn(
    async (body: { readonly activity: ActivitySnapshot }) => ({
      activity: body.activity,
      created: true,
    }),
  );
  const updateAdminActivity = vi.fn(
    async (_id: unknown, body: { readonly activity: ActivitySnapshot }) => ({
      activity: body.activity,
      created: false,
    }),
  );
  const getAnalyticsFunnel = vi.fn(async () => makeFunnelFixture());

  return {
    issueGuestSession: vi.fn(),
    listActivities: vi.fn(),
    initActivity: vi.fn(),
    createSession: vi.fn(),
    finishSession: vi.fn(),
    draw: vi.fn(),
    getLeaderboard: vi.fn(),
    getMyPrizes: vi.fn(),
    submitLead: vi.fn(),
    verifyRedeem: vi.fn(),
    getAdminActivity,
    createAdminActivity,
    updateAdminActivity,
    getAnalyticsFunnel,
  } as unknown as GameApiClient;
}

describe("ActivityEditorDesk logic, validation, save API, and SSR markup", () => {
  it("calculates exact prize probability weights and handles add/remove prize mutations", () => {
    const baseDraft = createDraftFromSummary(makeSummary());
    const initialStats = calculatePrizeProbabilities(baseDraft.prizes);
    expect(initialStats.totalWeight).toBe(100);
    expect(initialStats.winningWeight).toBe(45);
    expect(initialStats.winRatePercent).toBeCloseTo(45, 5);
    expect(initialStats.segments.map((s) => Number(s.percent.toFixed(4)))).toEqual([
      10, 35, 55,
    ]);

    const added = addPrizeToDraft(baseDraft);
    expect(added.prizes).toHaveLength(4);
    const addedStats = calculatePrizeProbabilities(added.prizes);
    expect(addedStats.totalWeight).toBe(110);
    expect(addedStats.winningWeight).toBe(55);
    expect(addedStats.winRatePercent).toBeCloseTo(50, 5);

    const removed = removePrizeFromDraft(added, 3);
    expect(removed.prizes).toHaveLength(3);

    // Deleting down to 1 prize keeps the last prize safely
    const oneLeft = removePrizeFromDraft(
      removePrizeFromDraft(baseDraft, 2),
      1,
    );
    expect(oneLeft.prizes).toHaveLength(1);
    expect(removePrizeFromDraft(oneLeft, 0).prizes).toHaveLength(1);
  });

  it("validates duplicate prizeIds, date order, and totalWeight <= 0 before saving", () => {
    const base = createDraftFromSummary(makeSummary());
    expect(validateAndBuildActivitySnapshot(base).ok).toBe(true);

    // Duplicate prizeId rejected
    const dupIdDraft = {
      ...base,
      prizes: base.prizes.map((p) => ({ ...p, prizeId: "same-id" })),
    };
    const dupResult = validateAndBuildActivitySnapshot(dupIdDraft);
    expect(dupResult.ok).toBe(false);
    if (!dupResult.ok) {
      expect(dupResult.message).toContain("重复");
    }

    // endsAt <= startsAt rejected
    const badDateResult = validateAndBuildActivitySnapshot({
      ...base,
      startsAt: "2028-01-01T00:00:00+08:00",
      endsAt: "2027-01-01T00:00:00+08:00",
    });
    expect(badDateResult.ok).toBe(false);

    // Zero total weight rejected
    const zeroWeightResult = validateAndBuildActivitySnapshot({
      ...base,
      prizes: base.prizes.map((p) => ({ ...p, weight: 0 })),
    });
    expect(zeroWeightResult.ok).toBe(false);
  });

  it("blocks edit save before loading from server, preserves fields after Load -> Save, refreshes inventory, and creates clones via POST", async () => {
    const api = makeMockApi();
    const placeholderDraft = createDraftFromSummary(makeSummary());

    // 1. Edit mode BEFORE loading from server MUST fail safely without calling updateAdminActivity
    const unloadedRes = await submitActivityEditorDraft({
      api,
      mode: "edit",
      draft: placeholderDraft,
      adminKey: "secret-admin-key",
      loadedSnapshot: null,
      selectedActivityId: "act-spring-wheel",
    });
    expect(unloadedRes.ok).toBe(false);
    if (!unloadedRes.ok) {
      expect(unloadedRes.message).toContain("载入活动");
    }
    expect(api.updateAdminActivity).not.toHaveBeenCalled();

    // 2. Load from server, verify missing admin key rejected, then edit and save preserving skin & engineParams
    const loaded = await api.getAdminActivity(parseActivityId("act-spring-wheel"), {
      adminKey: "secret-admin-key",
    });
    const loadedDraft = {
      ...snapshotToEditorDraft(loaded.activity),
      title: "新春大转盘 · 已编辑标题",
    };

    const missingKey = await submitActivityEditorDraft({
      api,
      mode: "edit",
      draft: loadedDraft,
      adminKey: "   ",
      loadedSnapshot: loaded.activity,
      selectedActivityId: "act-spring-wheel",
    });
    expect(missingKey.ok).toBe(false);
    expect(api.updateAdminActivity).not.toHaveBeenCalled();

    // Switching selectedActivityId without reloading also blocks edit save
    const mismatchedSelection = await submitActivityEditorDraft({
      api,
      mode: "edit",
      draft: loadedDraft,
      adminKey: "secret-admin-key",
      loadedSnapshot: loaded.activity,
      selectedActivityId: "act-other-activity",
    });
    expect(mismatchedSelection.ok).toBe(false);
    expect(api.updateAdminActivity).not.toHaveBeenCalled();

    // Edit mode after Load calls PUT updateAdminActivity with full preserved server fields & refreshes inventory
    const editRes = await submitActivityEditorDraft({
      api,
      mode: "edit",
      draft: loadedDraft,
      adminKey: "secret-admin-key",
      loadedSnapshot: loaded.activity,
      selectedActivityId: "act-spring-wheel",
    });
    expect(editRes.ok).toBe(true);
    if (editRes.ok) {
      expect(editRes.inventoryMap["srv-p1"]).toBe(88);
    }
    expect(api.updateAdminActivity).toHaveBeenCalledTimes(1);
    expect(api.updateAdminActivity).toHaveBeenCalledWith(
      parseActivityId("act-spring-wheel"),
      expect.objectContaining({
        activity: expect.objectContaining({
          activityId: "act-spring-wheel",
          title: "新春大转盘 · 已编辑标题",
          engineParams: { spinDurationMs: 4200 },
          skin: expect.objectContaining({ centerButtonText: "立即抽奖" }),
        }),
      }),
      { adminKey: "secret-admin-key" },
    );

    // 3. Create mode calls POST createAdminActivity on cloned draft
    const cloned = createCloneDraft(loadedDraft, "9090");
    const createRes = await submitActivityEditorDraft({
      api,
      mode: "create",
      draft: cloned,
      adminKey: "secret-admin-key",
      loadedSnapshot: loaded.activity,
    });
    expect(createRes.ok).toBe(true);
    expect(api.createAdminActivity).toHaveBeenCalledTimes(1);
    expect(api.createAdminActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        activity: expect.objectContaining({
          activityId: cloned.activityId,
        }),
      }),
      { adminKey: "secret-admin-key" },
    );
  });

  it("renders visual editor controls, probability bar, and canonical skin pickers", () => {
    const api = makeMockApi();
    const html = renderToStaticMarkup(
      createElement(ActivityEditorDesk, {
        api,
        activities: [makeSummary()],
        initialActivityId: parseActivityId("act-spring-wheel"),
        onSaved: () => {},
        onPreviewActivity: () => {},
      }),
    );

    expect(html).toContain('data-testid="editor-admin-key"');
    expect(html).toContain('data-testid="editor-save-btn"');
    expect(html).toContain('data-testid="editor-prob-bar"');
    expect(html).toContain('data-testid="editor-add-prize-btn"');
    expect(html).toContain("themePrimary");
    expect(html).toContain("accentColor");
    expect(html).toContain("themeBgTop");
    expect(html).toContain("themeBgBottom");
    expect(html).toContain("45.0%");
  });
});

describe("AnalyticsDashboard KPIs, 8-stage SVG funnel, and prize breakdown", () => {
  it("computes accurate KPIs, 8 stage conversion percentages, and fetches via getAnalyticsFunnel", async () => {
    const funnel = makeFunnelFixture();
    const kpis = computeAnalyticsKpis(funnel);
    expect(kpis.totalActivities).toBe(1);
    expect(kpis.uniqueParticipants).toBe(120);
    expect(kpis.winRatePercent).toBeCloseTo(40, 5); // 40 / 100
    expect(kpis.fulfillmentRatePercent).toBeCloseTo(75, 5); // (12 + 18) / 40

    const visuals = buildFunnelStageVisuals(funnel.steps);
    expect(visuals).toHaveLength(8);
    expect(visuals[0]?.rateFromInitPercent).toBe(100);
    expect(visuals[1]?.stepConversionPercent).toBeCloseTo(80, 5); // 160 / 200
    expect(visuals[5]?.stepConversionPercent).toBeCloseTo(40, 5); // 40 / 100

    const api = makeMockApi();
    const missingKey = await fetchAnalyticsFunnelReport({
      api,
      activityId: null,
      adminKey: "",
    });
    expect(missingKey.ok).toBe(false);

    const fetched = await fetchAnalyticsFunnelReport({
      api,
      activityId: parseActivityId("act-spring-wheel"),
      adminKey: "demo-admin",
    });
    expect(fetched.ok).toBe(true);
    expect(api.getAnalyticsFunnel).toHaveBeenCalledWith(
      parseActivityId("act-spring-wheel"),
      { adminKey: "demo-admin" },
    );
  });

  it("renders all 8 funnel stages in inline SVG, 4 KPI cards, and prize breakdown table", () => {
    const api = makeMockApi();
    const html = renderToStaticMarkup(
      createElement(AnalyticsDashboard, {
        api,
        activities: [makeSummary()],
        onSelectActivity: () => {},
        initialFunnel: makeFunnelFixture(),
      }),
    );

    expect(html).toContain('data-testid="analytics-admin-key"');
    expect(html).toContain('data-testid="analytics-refresh-btn"');
    expect(html).toContain('data-testid="analytics-funnel-svg"');
    expect(html).toContain('data-testid="analytics-prize-table"');

    for (const label of [
      "浏览初始化",
      "开始参与",
      "完成挑战",
      "达标可抽",
      "发起抽奖",
      "成功中奖",
      "提交留资",
      "到店核销",
    ]) {
      expect(html).toContain(label);
    }

    expect(html).toContain("120 人");
    expect(html).toContain("40.0%");
    expect(html).toContain("75.0%");
    expect(html).toContain("一等奖 定制礼盒");
    expect(html).toContain("二等奖 瑞幸咖啡券");
    expect(html).toContain("72 / 100");
  });
});

describe("QrPosterModal rendering, canvas drawing, and Workbench zero-secret wiring", () => {
  it("renders null when closed and renders 1080x1920 canvas + download/copy/close buttons when open", () => {
    const closedHtml = renderToStaticMarkup(
      createElement(QrPosterModal, {
        open: false,
        activityId: parseActivityId("act-xiangqi-endgame"),
        title: "象棋残局破阵",
        subtitle: "45秒绝杀闯关赢好礼",
        coverUrl: "/assets/saas/cover-spring-wheel.jpg",
        shareUrl:
          "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame",
        onClose: () => {},
      }),
    );
    expect(closedHtml).toBe("");

    const openHtml = renderToStaticMarkup(
      createElement(QrPosterModal, {
        open: true,
        activityId: parseActivityId("act-xiangqi-endgame"),
        title: "象棋残局破阵",
        subtitle: "45秒绝杀闯关赢好礼",
        coverUrl: "/assets/saas/cover-spring-wheel.jpg",
        shareUrl:
          "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame",
        onClose: () => {},
      }),
    );
    expect(openHtml).toContain('data-testid="qr-poster-modal"');
    expect(openHtml).toContain('data-testid="qr-poster-canvas"');
    expect(openHtml).toContain(`width="${QR_POSTER_WIDTH}"`);
    expect(openHtml).toContain(`height="${QR_POSTER_HEIGHT}"`);
    expect(openHtml).toContain('data-testid="qr-poster-download-btn"');
    expect(openHtml).toContain("下载高清海报 PNG");
    expect(openHtml).toContain('data-testid="qr-poster-copy-btn"');
    expect(openHtml).toContain('data-testid="qr-poster-close-btn"');
  });

  it("draws poster graphics and real QR modules onto a 2D canvas context safely", () => {
    const fillRectCalls: number[][] = [];
    const fillTextCalls: Array<{ readonly text: string; readonly maxWidth?: number }> = [];
    const mockGrad = { addColorStop: vi.fn() };
    const mockCtx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "top",
      createLinearGradient: vi.fn(() => mockGrad),
      fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
        fillRectCalls.push([x, y, w, h]);
      }),
      fillText: vi.fn((text: string, _x: number, _y: number, maxWidth?: number) => {
        fillTextCalls.push({ text, maxWidth });
      }),
      measureText: vi.fn((text: string) => ({ width: text.length * 28 })),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      clip: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    const normalRes = drawQrPosterCanvas(mockCtx, {
      activityId: "act-xiangqi-endgame",
      title: "象棋残局破阵 · 45秒绝杀闯关",
      subtitle: "微信扫码参与即刻赢取咖啡券",
      shareUrl:
        "https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame",
      coverImage: null,
    });
    expect(normalRes.qrOverflow).toBe(false);

    // Must draw background + cover + hundreds of real QR dark modules, and clamp activityId pill with maxWidth 320
    expect(fillRectCalls.length).toBeGreaterThan(250);
    expect(
      fillTextCalls.some((c) => c.text.includes("微信扫码 · 0 元参与赢好礼")),
    ).toBe(true);
    expect(
      fillTextCalls.some(
        (c) => c.text === "ID: act-xiangqi-endgame" && c.maxWidth === 320,
      ),
    ).toBe(true);

    // Overflow (>134 bytes) draws clear fallback text on canvas and renders modal warning banner
    const longUrl = `https://coolfishai.github.io/h5-games/player.html?activity=${"a".repeat(100)}`;
    const overflowRes = drawQrPosterCanvas(mockCtx, {
      activityId: "act-very-long-id",
      title: "超长链接测试",
      shareUrl: longUrl,
      coverImage: null,
    });
    expect(overflowRes.qrOverflow).toBe(true);
    expect(fillTextCalls.some((c) => c.text === "链接过长")).toBe(true);
    expect(fillTextCalls.some((c) => c.text === "请缩短活动 ID")).toBe(true);

    const overflowHtml = renderToStaticMarkup(
      createElement(QrPosterModal, {
        open: true,
        activityId: parseActivityId("act-very-long-id"),
        title: "超长链接测试",
        coverUrl: "/assets/saas/cover-spring-wheel.jpg",
        shareUrl: longUrl,
        onClose: () => {},
      }),
    );
    expect(overflowHtml).toContain('data-testid="qr-poster-warning"');
    expect(overflowHtml).toContain("链接过长");
  });

  it("wires lazy components in App.tsx and never embeds ADMIN_API_KEY from import.meta.env", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const appCode = readFileSync(path.join(srcRoot, "App.tsx"), "utf8");
    const editorCode = readFileSync(
      path.join(srcRoot, "components/ActivityEditorDesk.tsx"),
      "utf8",
    );
    const analyticsCode = readFileSync(
      path.join(srcRoot, "components/AnalyticsDashboard.tsx"),
      "utf8",
    );
    const posterCode = readFileSync(
      path.join(srcRoot, "components/QrPosterModal.tsx"),
      "utf8",
    );

    expect(appCode).toContain('import("./components/ActivityEditorDesk.js")');
    expect(appCode).toContain('import("./components/AnalyticsDashboard.js")');
    expect(appCode).toContain('import("./components/QrPosterModal.js")');
    expect(appCode).toContain('data-testid="workbench-nav-editor"');
    expect(appCode).toContain('data-testid="workbench-nav-analytics"');
    expect(appCode).toContain('data-testid="open-qr-poster-btn"');

    for (const code of [appCode, editorCode, analyticsCode, posterCode]) {
      expect(code).not.toContain("VITE_ADMIN_API_KEY");
      expect(code).not.toContain("import.meta.env.ADMIN_API_KEY");
      expect(code).not.toContain("PARTICIPANT_TOKEN_SECRET");
    }
  });
});
