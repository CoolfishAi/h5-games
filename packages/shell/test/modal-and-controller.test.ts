import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ActivityInitResponseSchema,
  ActivitySnapshotSchema,
  DrawResponseSchema,
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  type ActivityInitResponse,
  type LeadInfo,
  type LeadSubmittedPrizeRecord,
  type PrizeRecordId,
} from "@h5-games/contract";
import {
  ActivityKitModal,
  PrizeResultModal,
  createGameApiClient,
  mountStageRuntime,
  resolveStageMountTarget,
  runActivityReload,
  shouldAllowLotteryDrawRequest,
  shouldPauseRuntimeForShell,
  shouldRenderPrizeThumbImage,
} from "../src/index.js";

const ISO_START = "2026-01-01T00:00:00+08:00";
const ISO_END = "2028-12-31T23:59:59+08:00";
const ISO_NOW = "2026-05-10T08:00:00+08:00";

const noopSubmitLead = async (
  _recordId: PrizeRecordId,
  _lead: LeadInfo,
): Promise<LeadSubmittedPrizeRecord> => {
  throw new Error("not used in static render test");
};

describe("PrizeResultModal 3D prize thumbnails", () => {
  it("renders prizeImageUrl thumbnail for issued win records while preserving E2E testids", () => {
    const draw = DrawResponseSchema.parse({
      drawId: "draw-1",
      idempotencyKey: "idemp-1",
      replayed: false,
      remainingPlaysToday: 4,
      outcome: {
        kind: "win",
        record: {
          recordId: parsePrizeRecordId("rec-1"),
          activityId: "act-spring-wheel",
          participantId: "guest-1",
          prizeId: "prize-coffee",
          prizeName: "二等奖 瑞幸咖啡券",
          prizeImageUrl: "/assets/nano-banana/prize-coffee.jpg",
          wonAt: ISO_NOW,
          status: "issued",
          kind: "redeem_code",
          redeemCode: "CF-COFF-2026",
          instructions: "到店核销",
          expiresAt: ISO_END,
        },
      },
    });

    const html = renderToStaticMarkup(
      createElement(PrizeResultModal, {
        draw,
        remainingPlaysToday: 4,
        onSubmitLead: noopSubmitLead,
        onLeadSubmitted: () => {},
        onOpenMyPrizes: () => {},
        onClose: () => {},
      }),
    );

    expect(html).toContain('data-testid="prize-result-modal"');
    expect(html).toContain('data-testid="prize-result-title"');
    expect(html).toContain('data-testid="prize-result-thumb"');
    expect(html).toContain('src="/assets/nano-banana/prize-coffee.jpg"');
  });

  it("renders prizeImageUrl thumbnail for pending_lead win records", () => {
    const draw = DrawResponseSchema.parse({
      drawId: "draw-2",
      idempotencyKey: "idemp-2",
      replayed: false,
      remainingPlaysToday: 4,
      outcome: {
        kind: "win",
        record: {
          recordId: parsePrizeRecordId("rec-2"),
          activityId: "act-spring-wheel",
          participantId: "guest-1",
          prizeId: "prize-giftbox",
          prizeName: "一等奖 定制礼盒",
          prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
          wonAt: ISO_NOW,
          status: "pending_lead",
          kind: "lead_capture",
          requiredFields: ["name", "phone"],
        },
      },
    });

    const html = renderToStaticMarkup(
      createElement(PrizeResultModal, {
        draw,
        remainingPlaysToday: 4,
        onSubmitLead: noopSubmitLead,
        onLeadSubmitted: () => {},
        onOpenMyPrizes: () => {},
        onClose: () => {},
      }),
    );

    expect(html).toContain('data-testid="prize-result-thumb"');
    expect(html).toContain('src="/assets/nano-banana/prize-giftbox.jpg"');
  });
});

describe("ActivityKitModal prize pool thumbnails", () => {
  it("renders each prize imageUrl inside the prize pool grid", () => {
    const activity = ActivitySnapshotSchema.parse({
      activityId: "act-spring-wheel",
      title: "幸运大转盘",
      engineId: "wheel-lottery",
      status: "active",
      startsAt: ISO_START,
      endsAt: ISO_END,
      skin: { themePrimary: "#e11d48" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "幸运大转盘",
        description: "抽奖",
        imageUrl: "/assets/saas/cover-spring-wheel.jpg",
      },
      prizes: [
        {
          prizeId: "prize-giftbox",
          kind: "lead_capture",
          name: "一等奖 定制礼盒",
          imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
          weight: 20,
          totalStock: 5,
          requiredFields: ["name", "phone"],
        },
        {
          prizeId: "prize-miss",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 80,
        },
      ],
      engineParams: {},
    });

    const api = createGameApiClient({ baseUrl: "", getHeaders: () => ({}) });
    const html = renderToStaticMarkup(
      createElement(ActivityKitModal, {
        initialTab: "info",
        activity,
        prizeInventory: [
          { prizeId: parsePrizeId("prize-giftbox"), remainingStock: 3 },
        ],
        api,
        onSubmitLead: noopSubmitLead,
        onClose: () => {},
      }),
    );

    expect(html).toContain('data-testid="activity-kit-modal"');
    expect(html).toContain('data-testid="kit-prize-thumb"');
    expect(html).toContain('src="/assets/nano-banana/prize-giftbox.jpg"');
    expect(html).toContain('src="/assets/nano-banana/prize-lucky-charm.jpg"');
  });
});

describe("resolveStageMountTarget for lazy game page attachment", () => {
  it("prefers state-tracked attached node when lazy page mounts after controller init and falls back to ref", () => {
    const lateDiv = { tagName: "DIV", id: "late" } as unknown as HTMLDivElement;
    const legacyRefDiv = {
      tagName: "DIV",
      id: "legacy",
    } as unknown as HTMLDivElement;

    expect(resolveStageMountTarget(null, null)).toBeNull();
    expect(resolveStageMountTarget(null, legacyRefDiv)).toBe(legacyRefDiv);
    expect(resolveStageMountTarget(lateDiv, legacyRefDiv)).toBe(lateDiv);
  });

  it("resets PrizeThumb failure state when src transitions to a new valid URL", () => {
    expect(shouldRenderPrizeThumbImage("/broken.jpg", "/broken.jpg")).toBe(false);
    expect(
      shouldRenderPrizeThumbImage(
        "/assets/nano-banana/prize-coffee.jpg",
        "/broken.jpg",
      ),
    ).toBe(true);
    expect(shouldRenderPrizeThumbImage("   ", null)).toBe(false);
  });

  it("mounts activeModule once only after container attaches late, applies skin/mute, and destroys cleanly including async cancellation", async () => {
    const activity = ActivitySnapshotSchema.parse({
      activityId: "act-late-mount",
      engineId: "golden-egg",
      title: "延迟挂载测试",
      status: "active",
      startsAt: ISO_START,
      endsAt: ISO_END,
      skin: { themePrimary: "#dc2626" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "延迟挂载",
        description: "desc",
        imageUrl: "/assets/saas/cover-golden-egg.jpg",
      },
      prizes: [
        {
          prizeId: "p1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: {},
    });

    let mountCount = 0;
    let destroyCount = 0;
    const appliedSkins: Readonly<Record<string, string>>[] = [];
    const mutedStates: boolean[] = [];

    const makeRuntime = () => ({
      start: () => {},
      pause: () => {},
      resume: () => {},
      applySkin: (s: Readonly<Record<string, string>>) => {
        appliedSkins.push(s);
      },
      setMuted: (m: boolean) => {
        mutedStates.push(m);
      },
      dispatch: () => {},
      reset: () => {},
      destroy: () => {
        destroyCount += 1;
      },
    });

    const syncModule = {
      manifest: {} as never,
      mount: () => {
        mountCount += 1;
        return makeRuntime();
      },
    };

    const noopCleanup = mountStageRuntime({
      container: null,
      activeModule: syncModule,
      activeActivity: activity,
      hostEnv: "browser",
      getMuted: () => true,
      getLatestSkin: () => ({ themePrimary: "#111111" }),
      emit: () => {},
      onRuntimeMounted: () => {},
      onRuntimeCleared: () => {},
    });
    expect(mountCount).toBe(0);
    noopCleanup();

    const mountedRefs: unknown[] = [];
    const lateDiv = { tagName: "DIV" } as unknown as HTMLDivElement;
    const cleanup = mountStageRuntime({
      container: lateDiv,
      activeModule: syncModule,
      activeActivity: activity,
      hostEnv: "browser",
      getMuted: () => true,
      getLatestSkin: () => ({ themePrimary: "#991b1b" }),
      emit: () => {},
      onRuntimeMounted: (rt) => mountedRefs.push(rt),
      onRuntimeCleared: () => mountedRefs.push(null),
    });
    await Promise.resolve();
    expect(mountCount).toBe(1);
    expect(appliedSkins).toEqual([{ themePrimary: "#991b1b" }]);
    expect(mutedStates).toEqual([true]);
    expect(mountedRefs).toHaveLength(1);

    cleanup();
    expect(destroyCount).toBe(1);
    expect(mountedRefs[mountedRefs.length - 1]).toBeNull();

    let resolveAsyncMount!: (rt: ReturnType<typeof makeRuntime>) => void;
    const asyncModule = {
      manifest: {} as never,
      mount: () =>
        new Promise<ReturnType<typeof makeRuntime>>((resolve) => {
          resolveAsyncMount = resolve;
        }),
    };
    let storedCancelled = false;
    const cancelPending = mountStageRuntime({
      container: lateDiv,
      activeModule: asyncModule,
      activeActivity: activity,
      hostEnv: "browser",
      getMuted: () => false,
      getLatestSkin: () => undefined,
      emit: () => {},
      onRuntimeMounted: () => {
        storedCancelled = true;
      },
      onRuntimeCleared: () => {},
    });
    cancelPending();
    resolveAsyncMount(makeRuntime());
    await Promise.resolve();
    expect(storedCancelled).toBe(false);
    expect(destroyCount).toBe(2);
  });

  it("pauses runtime whenever a shell modal is open and blocks lottery draw requests outside clean ready state", () => {
    expect(shouldPauseRuntimeForShell("ready", null)).toBe(false);
    expect(shouldPauseRuntimeForShell("playing", null)).toBe(false);
    expect(shouldPauseRuntimeForShell("drawing", null)).toBe(false);

    expect(shouldPauseRuntimeForShell("ready", "prizes")).toBe(true);
    expect(shouldPauseRuntimeForShell("ready", "info")).toBe(true);
    expect(shouldPauseRuntimeForShell("prize_result", null)).toBe(true);
    expect(shouldPauseRuntimeForShell("settled", null)).toBe(true);
    expect(shouldPauseRuntimeForShell("error", null)).toBe(true);

    expect(shouldAllowLotteryDrawRequest("ready", false, null)).toBe(true);
    expect(shouldAllowLotteryDrawRequest("ready", true, null)).toBe(false);
    expect(shouldAllowLotteryDrawRequest("ready", false, "prizes")).toBe(false);
    expect(shouldAllowLotteryDrawRequest("prize_result", false, null)).toBe(false);
    expect(shouldAllowLotteryDrawRequest("drawing", false, null)).toBe(false);
  });

  it("pauses runtime immediately after async mount if a modal opened mid-mount", async () => {
    const activity = ActivitySnapshotSchema.parse({
      activityId: "act-mid-mount-pause",
      engineId: "shake-gift",
      title: "异步挂载暂停竞态测试",
      status: "active",
      startsAt: ISO_START,
      endsAt: ISO_END,
      skin: { themePrimary: "#e11d48" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "测试",
        description: "desc",
        imageUrl: "/assets/saas/cover-shake-gift.jpg",
      },
      prizes: [
        {
          prizeId: "p1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: {},
    });

    let pauseCalls = 0;
    let resolveMount!: (rt: ReturnType<typeof makeRt>) => void;
    const makeRt = () => ({
      start: () => {},
      pause: () => {
        pauseCalls += 1;
      },
      resume: () => {},
      applySkin: () => {},
      setMuted: () => {},
      dispatch: () => {},
      reset: () => {},
      destroy: () => {},
    });

    const lateDiv = { tagName: "DIV" } as unknown as HTMLDivElement;
    const cleanup = mountStageRuntime({
      container: lateDiv,
      activeModule: {
        manifest: {} as never,
        mount: () => new Promise((resolve) => { resolveMount = resolve; }),
      },
      activeActivity: activity,
      hostEnv: "browser",
      getMuted: () => false,
      getLatestSkin: () => undefined,
      getPaused: () => true,
      emit: () => {},
      onRuntimeMounted: () => {},
      onRuntimeCleared: () => {},
    });

    resolveMount(makeRt());
    await Promise.resolve();
    expect(pauseCalls).toBe(1);
    cleanup();
  });

  it("drops superseded and unmounted async reload results before forwarding skin or errors", async () => {
    const makeInit = (
      activityId: string,
      themePrimary: string,
    ): ActivityInitResponse =>
      ActivityInitResponseSchema.parse({
        activity: {
          activityId,
          engineId: "prop-tap-lottery",
          title: `活动 ${activityId}`,
          status: "active",
          startsAt: ISO_START,
          endsAt: ISO_END,
          skin: { themePrimary },
          rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
          share: {
            title: "测试",
            description: "desc",
            imageUrl: "/assets/saas/cover-spring-wheel.jpg",
          },
          prizes: [
            {
              prizeId: "p1",
              kind: "none",
              name: "谢谢参与",
              imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
              weight: 100,
            },
          ],
          engineParams: {},
        },
        participant: {
          participantId: parseParticipantId("guest_reload_test"),
          displayName: "测试玩家",
          hostEnv: "browser",
        },
        quota: {
          remainingPlaysToday: 5,
          maxPlaysPerDay: 5,
          totalPlaysUsed: 0,
        },
        prizeInventory: [],
        serverTime: ISO_NOW,
      });

    let activeSeq = 0;
    let mounted = true;
    const forwardedSkins: string[] = [];
    const errors: string[] = [];
    let resolveSlowInit!: (resp: ActivityInitResponse) => void;
    let rejectStaleInit!: (err: Error) => void;

    const seq1 = ++activeSeq;
    let slowInitEntered!: () => void;
    const slowInitReady = new Promise<void>((resolve) => {
      slowInitEntered = resolve;
    });
    const slowReload = runActivityReload({
      activityId: parseActivityId("act-slow"),
      isStale: () => !mounted || seq1 !== activeSeq,
      authenticate: async () => ({
        kind: "guest",
        participantId: parseParticipantId("guest_reload_test"),
        displayName: "测试玩家",
      }),
      initActivity: () =>
        new Promise<ActivityInitResponse>((resolve) => {
          resolveSlowInit = resolve;
          slowInitEntered();
        }),
      refreshGuestToken: async () => null,
      resolveEngine: async () => undefined,
      configureShare: async () => {},
      currentHref: () => "http://localhost/",
      onStart: () => {},
      onAuthenticated: () => {},
      onOAuthRedirect: () => {},
      onSuccess: (init) => {
        forwardedSkins.push(init.activity.skin["themePrimary"] ?? "");
      },
      onError: (msg) => errors.push(msg),
    });

    await slowInitReady;

    const seq2 = ++activeSeq;
    const fastReload = runActivityReload({
      activityId: parseActivityId("act-fast"),
      isStale: () => !mounted || seq2 !== activeSeq,
      authenticate: async () => ({
        kind: "guest",
        participantId: parseParticipantId("guest_reload_test"),
        displayName: "测试玩家",
      }),
      initActivity: async () => makeInit("act-fast", "#222222"),
      refreshGuestToken: async () => null,
      resolveEngine: async () => undefined,
      configureShare: async () => {},
      currentHref: () => "http://localhost/",
      onStart: () => {},
      onAuthenticated: () => {},
      onOAuthRedirect: () => {},
      onSuccess: (init) => {
        forwardedSkins.push(init.activity.skin["themePrimary"] ?? "");
      },
      onError: (msg) => errors.push(msg),
    });

    await fastReload;
    resolveSlowInit(makeInit("act-slow", "#111111"));
    await slowReload;

    expect(forwardedSkins).toEqual(["#222222"]);
    expect(errors).toEqual([]);

    const seq3 = ++activeSeq;
    let unmountedInitEntered!: () => void;
    const unmountedInitReady = new Promise<void>((resolve) => {
      unmountedInitEntered = resolve;
    });
    const unmountedReload = runActivityReload({
      activityId: parseActivityId("act-unmounted"),
      isStale: () => !mounted || seq3 !== activeSeq,
      authenticate: async () => ({
        kind: "guest",
        participantId: parseParticipantId("guest_reload_test"),
        displayName: "测试玩家",
      }),
      initActivity: () =>
        new Promise<ActivityInitResponse>((_resolve, reject) => {
          rejectStaleInit = reject;
          unmountedInitEntered();
        }),
      refreshGuestToken: async () => null,
      resolveEngine: async () => undefined,
      configureShare: async () => {},
      currentHref: () => "http://localhost/",
      onStart: () => {},
      onAuthenticated: () => {},
      onOAuthRedirect: () => {},
      onSuccess: (init) => {
        forwardedSkins.push(init.activity.skin["themePrimary"] ?? "");
      },
      onError: (msg) => errors.push(msg),
    });

    await unmountedInitReady;
    mounted = false;
    rejectStaleInit(new Error("late network failure after unmount"));
    await unmountedReload;

    expect(forwardedSkins).toEqual(["#222222"]);
    expect(errors).toEqual([]);
  });
});
