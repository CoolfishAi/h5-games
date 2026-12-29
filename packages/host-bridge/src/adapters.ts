import {
  ParticipantIdSchema,
  parseParticipantId,
  type ActivityId,
  type HostEnv,
  type ParticipantId,
} from "@h5-games/contract";
import type {
  AudioContextConstructor,
  HostAdapterContext,
  HostAdapterDefinition,
  HostAuthResult,
  HostWindowLike,
  SafeAreaInsets,
  SharePayload,
} from "./types.js";

const GUEST_STORAGE_KEY = "h5_games_guest_participant_id";
const ZERO_SAFE_AREA: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

const WECOM_UA_PATTERN = /wxwork/i;
const WECHAT_UA_PATTERN = /MicroMessenger/i;
const DOUYIN_UA_PATTERN = /aweme|BytedanceWebview|TTWebView/i;
const COMPANY_APP_UA_PATTERN = /CoolfishApp/i;

function getUserAgent(ctx: HostAdapterContext): string {
  return ctx.nav?.userAgent ?? "";
}

function readQueryParam(
  search: string | undefined,
  keys: readonly string[],
): string | null {
  if (!search) {
    return null;
  }
  const params = new URLSearchParams(search);
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) {
      return value;
    }
  }
  return null;
}

function formatGuestDisplayName(participantId: ParticipantId): string {
  const cleaned = participantId.replace(/[^A-Za-z0-9]/g, "");
  const suffix = cleaned.slice(-4).toUpperCase() || "0001";
  return `游客 ${suffix}`;
}

function resolveGuestIdentity(
  ctx: HostAdapterContext,
): Extract<HostAuthResult, { kind: "guest" }> {
  if (ctx.cachedGuestId !== undefined) {
    return {
      kind: "guest",
      participantId: ctx.cachedGuestId,
      displayName: formatGuestDisplayName(ctx.cachedGuestId),
    };
  }

  let storedRaw: string | null = null;
  if (ctx.storage) {
    try {
      storedRaw = ctx.storage.getItem(GUEST_STORAGE_KEY);
    } catch {
      storedRaw = null;
    }
  }

  const parsedStored = ParticipantIdSchema.safeParse(storedRaw);
  const participantId = parsedStored.success
    ? parsedStored.data
    : parseParticipantId(ctx.generateGuestId());

  ctx.cachedGuestId = participantId;

  if (!parsedStored.success && ctx.storage) {
    try {
      ctx.storage.setItem(GUEST_STORAGE_KEY, participantId);
    } catch {
      // Storage may be blocked in private or sandboxed webviews.
    }
  }

  return {
    kind: "guest",
    participantId,
    displayName: formatGuestDisplayName(participantId),
  };
}

function buildOAuthRedirectUrl(
  baseUrl: string,
  activityId: ActivityId,
  currentHref: string | undefined,
): string {
  const url = new URL(baseUrl);
  url.searchParams.set("activityId", activityId);
  if (currentHref) {
    url.searchParams.set("redirect_uri", currentHref);
  }
  return url.toString();
}

function parseInsetValue(raw: string): number {
  const numeric = Number.parseFloat(raw);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return 0;
  }
  return Math.round(numeric);
}

function normalizeSafeArea(
  raw: Partial<SafeAreaInsets> | undefined,
): SafeAreaInsets {
  if (!raw) {
    return { ...ZERO_SAFE_AREA };
  }
  const sanitize = (value: number | undefined): number => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      return 0;
    }
    return Math.round(value);
  };
  return {
    top: sanitize(raw.top),
    right: sanitize(raw.right),
    bottom: sanitize(raw.bottom),
    left: sanitize(raw.left),
  };
}

function readCssSafeArea(win: HostWindowLike | undefined): SafeAreaInsets {
  if (!win?.getRootCssProperty) {
    return { ...ZERO_SAFE_AREA };
  }
  return {
    top: parseInsetValue(win.getRootCssProperty("--safe-area-inset-top")),
    right: parseInsetValue(win.getRootCssProperty("--safe-area-inset-right")),
    bottom: parseInsetValue(win.getRootCssProperty("--safe-area-inset-bottom")),
    left: parseInsetValue(win.getRootCssProperty("--safe-area-inset-left")),
  };
}

function getAudioContextConstructor(
  win: HostWindowLike | undefined,
): AudioContextConstructor | undefined {
  return win?.AudioContext ?? win?.webkitAudioContext;
}

async function unlockWebAudio(win: HostWindowLike | undefined): Promise<void> {
  const Ctor = getAudioContextConstructor(win);
  if (!Ctor) {
    return;
  }
  try {
    const audioCtx = new Ctor();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    if (audioCtx.close) {
      await audioCtx.close();
    }
  } catch {
    // WebAudio unlock is best-effort across restricted mobile webviews.
  }
}

async function authenticateWechatFamily(
  env: "wechat" | "wecom",
  activityId: ActivityId,
  ctx: HostAdapterContext,
): Promise<HostAuthResult> {
  const queryToken = readQueryParam(ctx.win?.location?.search, [
    "token",
    "code",
  ]);
  if (queryToken) {
    return {
      kind: "token",
      token: queryToken,
      channel: env,
    };
  }

  const oauthBaseUrl = ctx.oauthBaseUrls[env];
  if (oauthBaseUrl) {
    return {
      kind: "oauth_redirect",
      redirectUrl: buildOAuthRedirectUrl(
        oauthBaseUrl,
        activityId,
        ctx.win?.location?.href,
      ),
    };
  }

  return resolveGuestIdentity(ctx);
}

async function configureWechatShare(
  payload: SharePayload,
  win: HostWindowLike | undefined,
): Promise<void> {
  const sdk = win?.wx;
  if (!sdk) {
    return;
  }
  const applyShare = (): void => {
    sdk.updateAppMessageShareData?.({
      title: payload.title,
      desc: payload.description,
      link: payload.linkUrl,
      imgUrl: payload.imageUrl,
    });
    sdk.updateTimelineShareData?.({
      title: payload.title,
      link: payload.linkUrl,
      imgUrl: payload.imageUrl,
    });
  };

  if (sdk.ready) {
    await new Promise<void>((resolve) => {
      sdk.ready?.(() => {
        applyShare();
        resolve();
      });
    });
    return;
  }

  applyShare();
}

async function unlockWechatAudio(
  win: HostWindowLike | undefined,
): Promise<void> {
  const bridge = win?.WeixinJSBridge;
  if (bridge?.invoke) {
    await new Promise<void>((resolve) => {
      bridge.invoke?.("getNetworkType", {}, () => {
        resolve();
      });
    });
  }
  await unlockWebAudio(win);
}

function closeWechatWindow(win: HostWindowLike | undefined): void {
  if (win?.wx?.closeWindow) {
    win.wx.closeWindow();
    return;
  }
  if (win?.WeixinJSBridge?.invoke) {
    win.WeixinJSBridge.invoke("closeWindow", {});
    return;
  }
  win?.close?.();
}

async function authenticateQueryOrGuest(
  env: HostEnv,
  ctx: HostAdapterContext,
): Promise<HostAuthResult> {
  const token = readQueryParam(ctx.win?.location?.search, ["token"]);
  if (token) {
    return {
      kind: "token",
      token,
      channel: env,
    };
  }
  return resolveGuestIdentity(ctx);
}

export const HOST_ADAPTERS: readonly [
  HostAdapterDefinition,
  ...HostAdapterDefinition[],
] = [
  {
    env: "wecom",
    capabilities: {
      nativeAuth: true,
      share: true,
      followGuide: false,
      haptic: true,
    },
    matches: (ctx) => WECOM_UA_PATTERN.test(getUserAgent(ctx)),
    authenticate: (activityId, ctx) =>
      authenticateWechatFamily("wecom", activityId, ctx),
    configureShare: (payload, ctx) => configureWechatShare(payload, ctx.win),
    unlockAudio: (ctx) => unlockWechatAudio(ctx.win),
    getSafeArea: (ctx) => readCssSafeArea(ctx.win),
    close: (ctx) => closeWechatWindow(ctx.win),
  },
  {
    env: "wechat",
    capabilities: {
      nativeAuth: true,
      share: true,
      followGuide: true,
      haptic: true,
    },
    matches: (ctx) => WECHAT_UA_PATTERN.test(getUserAgent(ctx)),
    authenticate: (activityId, ctx) =>
      authenticateWechatFamily("wechat", activityId, ctx),
    configureShare: (payload, ctx) => configureWechatShare(payload, ctx.win),
    unlockAudio: (ctx) => unlockWechatAudio(ctx.win),
    getSafeArea: (ctx) => readCssSafeArea(ctx.win),
    close: (ctx) => closeWechatWindow(ctx.win),
  },
  {
    env: "douyin",
    capabilities: {
      nativeAuth: false,
      share: true,
      followGuide: false,
      haptic: true,
    },
    matches: (ctx) => DOUYIN_UA_PATTERN.test(getUserAgent(ctx)),
    authenticate: (_activityId, ctx) =>
      authenticateQueryOrGuest("douyin", ctx),
    configureShare: async () => {
      // Douyin H5 share uses page metadata / native container hooks.
    },
    unlockAudio: (ctx) => unlockWebAudio(ctx.win),
    getSafeArea: (ctx) => readCssSafeArea(ctx.win),
    close: (ctx) => {
      ctx.win?.close?.();
    },
  },
  {
    env: "company_app",
    capabilities: {
      nativeAuth: true,
      share: true,
      followGuide: false,
      haptic: true,
    },
    matches: (ctx) =>
      Boolean(ctx.win?.__COMPANY_APP_BRIDGE__) ||
      COMPANY_APP_UA_PATTERN.test(getUserAgent(ctx)),
    authenticate: async (activityId, ctx) => {
      const nativeBridge = ctx.win?.__COMPANY_APP_BRIDGE__;
      if (nativeBridge?.getAuthToken) {
        const nativeToken = (await nativeBridge.getAuthToken(activityId)).trim();
        if (nativeToken.length > 0) {
          return {
            kind: "token",
            token: nativeToken,
            channel: "company_app",
          };
        }
      }
      const queryToken = readQueryParam(ctx.win?.location?.search, [
        "token",
        "app_token",
      ]);
      if (queryToken) {
        return {
          kind: "token",
          token: queryToken,
          channel: "company_app",
        };
      }
      return resolveGuestIdentity(ctx);
    },
    configureShare: async (payload, ctx) => {
      await ctx.win?.__COMPANY_APP_BRIDGE__?.configureShare?.(payload);
    },
    unlockAudio: (ctx) => unlockWebAudio(ctx.win),
    getSafeArea: (ctx) => {
      const nativeInsets = ctx.win?.__COMPANY_APP_BRIDGE__?.getSafeArea?.();
      if (nativeInsets) {
        return normalizeSafeArea(nativeInsets);
      }
      return readCssSafeArea(ctx.win);
    },
    close: (ctx) => {
      const nativeBridge = ctx.win?.__COMPANY_APP_BRIDGE__;
      if (nativeBridge?.close) {
        nativeBridge.close();
        return;
      }
      ctx.win?.close?.();
    },
  },
  {
    env: "browser",
    capabilities: {
      nativeAuth: false,
      share: false,
      followGuide: false,
      haptic: false,
    },
    matches: () => true,
    authenticate: (_activityId, ctx) =>
      authenticateQueryOrGuest("browser", ctx),
    configureShare: async () => {
      // Standard browser share requires a direct user gesture.
    },
    unlockAudio: (ctx) => unlockWebAudio(ctx.win),
    getSafeArea: (ctx) => readCssSafeArea(ctx.win),
    close: (ctx) => {
      ctx.win?.close?.();
    },
  },
];
