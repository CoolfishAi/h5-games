import type { HostEnv } from "@h5-games/contract";
import { HOST_ADAPTERS } from "./adapters.js";
import type {
  AudioContextConstructor,
  AudioContextLike,
  CompanyAppNativeBridge,
  HostAdapterContext,
  HostAdapterDefinition,
  HostBridge,
  HostNavigatorLike,
  HostRuntimeDeps,
  HostWindowLike,
  SafeAreaInsets,
  SharePayload,
  StorageLike,
  WechatJsSdk,
  WeixinJsBridge,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAudioContextLike(value: unknown): value is AudioContextLike {
  return (
    isRecord(value) &&
    typeof value.state === "string" &&
    typeof value.resume === "function"
  );
}

function readOptionalNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const val = record[key];
  return typeof val === "number" ? val : undefined;
}

function extractCompanyAppBridge(
  value: unknown,
): CompanyAppNativeBridge | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const rawGetAuthToken = value.getAuthToken;
  const rawConfigureShare = value.configureShare;
  const rawGetSafeArea = value.getSafeArea;
  const rawClose = value.close;

  return {
    getAuthToken:
      typeof rawGetAuthToken === "function"
        ? async (activityId: string): Promise<string> => {
            const result: unknown = await rawGetAuthToken.call(value, activityId);
            return typeof result === "string" ? result : "";
          }
        : undefined,
    configureShare:
      typeof rawConfigureShare === "function"
        ? async (payload: SharePayload): Promise<void> => {
            await rawConfigureShare.call(value, payload);
          }
        : undefined,
    getSafeArea:
      typeof rawGetSafeArea === "function"
        ? (): Partial<SafeAreaInsets> => {
            const raw: unknown = rawGetSafeArea.call(value);
            if (!isRecord(raw)) {
              return {};
            }
            return {
              top: readOptionalNumber(raw, "top"),
              right: readOptionalNumber(raw, "right"),
              bottom: readOptionalNumber(raw, "bottom"),
              left: readOptionalNumber(raw, "left"),
            };
          }
        : undefined,
    close:
      typeof rawClose === "function"
        ? (): void => {
            rawClose.call(value);
          }
        : undefined,
  };
}

function extractWechatJsSdk(value: unknown): WechatJsSdk | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const rawReady = value.ready;
  const rawAppShare = value.updateAppMessageShareData;
  const rawTimelineShare = value.updateTimelineShareData;
  const rawCloseWindow = value.closeWindow;

  return {
    ready:
      typeof rawReady === "function"
        ? (callback: () => void) => {
            rawReady.call(value, callback);
          }
        : undefined,
    updateAppMessageShareData:
      typeof rawAppShare === "function"
        ? (payload) => {
            rawAppShare.call(value, payload);
          }
        : undefined,
    updateTimelineShareData:
      typeof rawTimelineShare === "function"
        ? (payload) => {
            rawTimelineShare.call(value, payload);
          }
        : undefined,
    closeWindow:
      typeof rawCloseWindow === "function"
        ? () => {
            rawCloseWindow.call(value);
          }
        : undefined,
  };
}

function extractWeixinJsBridge(value: unknown): WeixinJsBridge | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const rawInvoke = value.invoke;
  if (typeof rawInvoke !== "function") {
    return {};
  }
  return {
    invoke: (api, params, callback) => {
      rawInvoke.call(value, api, params, callback);
    },
  };
}

function extractWebkitAudioCtor(
  value: unknown,
): AudioContextConstructor | undefined {
  if (typeof value !== "function") {
    return undefined;
  }
  const ctor = value;
  return class ValidatedWebkitAudioContext implements AudioContextLike {
    readonly state: string;
    private readonly inner: AudioContextLike;

    constructor() {
      const created: unknown = Reflect.construct(ctor, []);
      if (!isAudioContextLike(created)) {
        throw new TypeError("webkitAudioContext did not construct an AudioContextLike");
      }
      this.inner = created;
      this.state = created.state;
    }

    resume(): Promise<void> {
      return this.inner.resume();
    }

    close(): Promise<void> {
      return this.inner.close ? this.inner.close() : Promise.resolve();
    }
  };
}

function defaultGenerateGuestId(): string {
  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `guest-${randomPart}`;
}

function readDefaultWindow(): HostWindowLike | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  const win = window;
  const companyBridgeRaw: unknown = Reflect.get(win, "__COMPANY_APP_BRIDGE__");
  const wxRaw: unknown = Reflect.get(win, "wx");
  const weixinBridgeRaw: unknown = Reflect.get(win, "WeixinJSBridge");
  const webkitAudioRaw: unknown = Reflect.get(win, "webkitAudioContext");

  return {
    location: win.location,
    __COMPANY_APP_BRIDGE__: extractCompanyAppBridge(companyBridgeRaw),
    wx: extractWechatJsSdk(wxRaw),
    WeixinJSBridge: extractWeixinJsBridge(weixinBridgeRaw),
    AudioContext:
      typeof win.AudioContext === "function" ? win.AudioContext : undefined,
    webkitAudioContext: extractWebkitAudioCtor(webkitAudioRaw),
    getRootCssProperty: (property: string): string => {
      const root = win.document?.documentElement;
      if (!root || typeof win.getComputedStyle !== "function") {
        return "";
      }
      return win.getComputedStyle(root).getPropertyValue(property);
    },
    close: () => win.close(),
  };
}

function readDefaultNavigator(): HostNavigatorLike | undefined {
  return typeof navigator !== "undefined" ? navigator : undefined;
}

function readDefaultStorage(): StorageLike | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function buildAdapterContext(deps?: HostRuntimeDeps): HostAdapterContext {
  return {
    win: deps && "win" in deps ? deps.win : readDefaultWindow(),
    nav: deps && "nav" in deps ? deps.nav : readDefaultNavigator(),
    storage: deps && "storage" in deps ? deps.storage : readDefaultStorage(),
    oauthBaseUrls: deps?.oauthBaseUrls ?? {},
    generateGuestId: deps?.generateGuestId ?? defaultGenerateGuestId,
    cachedGuestId: undefined,
  };
}

export function resolveHostAdapter(
  deps?: HostRuntimeDeps,
): HostAdapterDefinition {
  const ctx = buildAdapterContext(deps);
  for (const adapter of HOST_ADAPTERS) {
    if (adapter.matches(ctx)) {
      return adapter;
    }
  }
  return HOST_ADAPTERS[HOST_ADAPTERS.length - 1] ?? HOST_ADAPTERS[0];
}

export function detectHostEnv(deps?: HostRuntimeDeps): HostEnv {
  return resolveHostAdapter(deps).env;
}

export function createHostBridge(deps?: HostRuntimeDeps): HostBridge {
  const ctx = buildAdapterContext(deps);
  let selected: HostAdapterDefinition = HOST_ADAPTERS[0];
  for (const adapter of HOST_ADAPTERS) {
    if (adapter.matches(ctx)) {
      selected = adapter;
      break;
    }
  }

  return {
    env: selected.env,
    capabilities: { ...selected.capabilities },
    authenticate: (activityId) => selected.authenticate(activityId, ctx),
    configureShare: (payload) => selected.configureShare(payload, ctx),
    unlockAudio: () => selected.unlockAudio(ctx),
    getSafeArea: () => selected.getSafeArea(ctx),
    close: () => selected.close(ctx),
  };
}

export { HOST_ADAPTERS } from "./adapters.js";
export type {
  AudioContextConstructor,
  AudioContextLike,
  CompanyAppNativeBridge,
  HostAdapterContext,
  HostAdapterDefinition,
  HostAuthResult,
  HostBridge,
  HostCapabilities,
  HostNavigatorLike,
  HostRuntimeDeps,
  HostWindowLike,
  SafeAreaInsets,
  SharePayload,
  StorageLike,
  WechatJsSdk,
  WeixinJsBridge,
} from "./types.js";
