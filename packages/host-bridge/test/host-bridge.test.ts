import { parseActivityId } from "@h5-games/contract";
import { describe, expect, it, vi } from "vitest";
import {
  HOST_ADAPTERS,
  createHostBridge,
  detectHostEnv,
  type HostWindowLike,
  type StorageLike,
} from "../src/index.js";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("HOST_ADAPTERS detection precedence", () => {
  it("registers wecom before wechat and keeps browser as the fallback adapter", () => {
    const envs = HOST_ADAPTERS.map((adapter) => adapter.env);
    expect(envs.indexOf("wecom")).toBeLessThan(envs.indexOf("wechat"));
    expect(envs[envs.length - 1]).toBe("browser");
  });

  it("detects wecom ahead of wechat when UA contains both wxwork and MicroMessenger", () => {
    const env = detectHostEnv({
      win: {},
      nav: {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 wxwork/4.1.20 MicroMessenger/7.0.1",
      },
    });
    expect(env).toBe("wecom");
  });

  it("detects wechat, douyin variants, company_app (bridge or UA), and browser fallback", () => {
    expect(
      detectHostEnv({
        win: {},
        nav: {
          userAgent:
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 MicroMessenger/8.0.48",
        },
      }),
    ).toBe("wechat");

    for (const ua of [
      "Mozilla/5.0 aweme_280000 JsSdk/1.0",
      "Mozilla/5.0 BytedanceWebview/d8a21c6",
      "Mozilla/5.0 TTWebView/0751130016001",
    ]) {
      expect(detectHostEnv({ win: {}, nav: { userAgent: ua } })).toBe("douyin");
    }

    expect(
      detectHostEnv({
        win: { __COMPANY_APP_BRIDGE__: {} },
        nav: { userAgent: "Mozilla/5.0 Safari/605.1.15" },
      }),
    ).toBe("company_app");

    expect(
      detectHostEnv({
        win: {},
        nav: { userAgent: "Mozilla/5.0 CoolfishApp/2.4.0" },
      }),
    ).toBe("company_app");

    expect(
      detectHostEnv({
        win: {},
        nav: { userAgent: "Mozilla/5.0 Chrome/126.0.0.0 Mobile Safari/537.36" },
      }),
    ).toBe("browser");
  });
});

describe("HostBridge capabilities and auth flows", () => {
  const activityId = parseActivityId("spring-wheel-2026");

  it("uses native company app token when bridge provides one", async () => {
    const getAuthToken = vi.fn(async () => "native-jwt-token-999");
    const configureShare = vi.fn(async () => undefined);
    const close = vi.fn();

    const bridge = createHostBridge({
      win: {
        __COMPANY_APP_BRIDGE__: {
          getAuthToken,
          configureShare,
          getSafeArea: () => ({ top: 44.4, bottom: 34, left: -10 }),
          close,
        },
      },
      nav: { userAgent: "Mozilla/5.0 CoolfishApp/2.4.0" },
      storage: createMemoryStorage(),
    });

    expect(bridge.env).toBe("company_app");
    expect(bridge.capabilities).toEqual({
      nativeAuth: true,
      share: true,
      followGuide: false,
      haptic: true,
    });

    const auth = await bridge.authenticate(activityId);
    expect(auth).toEqual({
      kind: "token",
      token: "native-jwt-token-999",
      channel: "company_app",
    });
    expect(getAuthToken).toHaveBeenCalledWith(activityId);

    const sharePayload = {
      title: "春日抽奖",
      description: "快来试试手气",
      imageUrl: "https://cdn.example.com/share.png",
      linkUrl: "https://h5.example.com/a/spring-wheel-2026",
    };
    await bridge.configureShare(sharePayload);
    expect(configureShare).toHaveBeenCalledWith(sharePayload);

    expect(bridge.getSafeArea()).toEqual({
      top: 44,
      right: 0,
      bottom: 34,
      left: 0,
    });

    bridge.close();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("handles wechat OAuth redirect, query code exchange, JSSDK share, audio unlock, and window close", async () => {
    const updateAppMessageShareData = vi.fn();
    const updateTimelineShareData = vi.fn();
    const closeWindow = vi.fn();
    const invoke = vi.fn(
      (_api: string, _params: Readonly<Record<string, unknown>>, cb?: (res: unknown) => void) => {
        cb?.({ err_msg: "ok" });
      },
    );
    const resume = vi.fn(async () => undefined);
    const closeAudio = vi.fn(async () => undefined);

    class FakeAudioContext {
      readonly state = "suspended";
      resume = resume;
      close = closeAudio;
    }

    const oauthWin: HostWindowLike = {
      location: {
        href: "https://h5.example.com/play?activity=spring-wheel-2026",
        search: "?activity=spring-wheel-2026",
        origin: "https://h5.example.com",
      },
      wx: {
        ready: (cb) => cb(),
        updateAppMessageShareData,
        updateTimelineShareData,
        closeWindow,
      },
      WeixinJSBridge: { invoke },
      AudioContext: FakeAudioContext,
    };

    const bridge = createHostBridge({
      win: oauthWin,
      nav: { userAgent: "Mozilla/5.0 MicroMessenger/8.0.50" },
      storage: createMemoryStorage(),
      oauthBaseUrls: {
        wechat: "https://auth.example.com/wechat/authorize",
      },
    });

    expect(bridge.env).toBe("wechat");
    expect(bridge.capabilities.followGuide).toBe(true);

    const authRedirect = await bridge.authenticate(activityId);
    expect(authRedirect.kind).toBe("oauth_redirect");
    if (authRedirect.kind === "oauth_redirect") {
      const parsedUrl = new URL(authRedirect.redirectUrl);
      expect(parsedUrl.origin + parsedUrl.pathname).toBe(
        "https://auth.example.com/wechat/authorize",
      );
      expect(parsedUrl.searchParams.get("activityId")).toBe("spring-wheel-2026");
      expect(parsedUrl.searchParams.get("redirect_uri")).toBe(
        "https://h5.example.com/play?activity=spring-wheel-2026",
      );
    }

    await bridge.configureShare({
      title: "邀请好友",
      description: "赢取好礼",
      imageUrl: "https://cdn.example.com/s.png",
      linkUrl: "https://h5.example.com/play",
    });
    expect(updateAppMessageShareData).toHaveBeenCalledWith({
      title: "邀请好友",
      desc: "赢取好礼",
      link: "https://h5.example.com/play",
      imgUrl: "https://cdn.example.com/s.png",
    });
    expect(updateTimelineShareData).toHaveBeenCalledWith({
      title: "邀请好友",
      link: "https://h5.example.com/play",
      imgUrl: "https://cdn.example.com/s.png",
    });

    await bridge.unlockAudio();
    expect(invoke).toHaveBeenCalledWith(
      "getNetworkType",
      {},
      expect.any(Function),
    );
    expect(resume).toHaveBeenCalledTimes(1);
    expect(closeAudio).toHaveBeenCalledTimes(1);

    bridge.close();
    expect(closeWindow).toHaveBeenCalledTimes(1);

    const codeBridge = createHostBridge({
      win: {
        location: {
          href: "https://h5.example.com/play?code=wx-oauth-code-123",
          search: "?code=wx-oauth-code-123",
          origin: "https://h5.example.com",
        },
      },
      nav: { userAgent: "Mozilla/5.0 wxwork/4.1 MicroMessenger/7.0" },
    });
    expect(codeBridge.env).toBe("wecom");
    expect(await codeBridge.authenticate(activityId)).toEqual({
      kind: "token",
      token: "wx-oauth-code-123",
      channel: "wecom",
    });
  });

  it("persists guest participant identity across bridge instances and survives blocked storage", async () => {
    const storage = createMemoryStorage();
    let seq = 0;
    const generateGuestId = () => {
      seq += 1;
      return `guest-abcd000${seq}`;
    };

    const bridgeA = createHostBridge({
      win: {},
      nav: { userAgent: "Mozilla/5.0 Chrome/126.0" },
      storage,
      generateGuestId,
    });
    const bridgeB = createHostBridge({
      win: {},
      nav: { userAgent: "Mozilla/5.0 Chrome/126.0" },
      storage,
      generateGuestId,
    });

    const firstAuth = await bridgeA.authenticate(activityId);
    const secondAuth = await bridgeB.authenticate(activityId);
    expect(firstAuth).toEqual({
      kind: "guest",
      participantId: "guest-abcd0001",
      displayName: "游客 0001",
    });
    expect(secondAuth).toEqual(firstAuth);
    expect(seq).toBe(1);

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("Storage blocked");
      },
      setItem: () => {
        throw new Error("Storage blocked");
      },
    };

    const blockedBridge = createHostBridge({
      win: {},
      nav: { userAgent: "Mozilla/5.0 Chrome/126.0" },
      storage: throwingStorage,
      generateGuestId: () => "guest-mem9999",
    });

    const memAuth1 = await blockedBridge.authenticate(activityId);
    const memAuth2 = await blockedBridge.authenticate(activityId);
    expect(memAuth1).toEqual({
      kind: "guest",
      participantId: "guest-mem9999",
      displayName: "游客 9999",
    });
    expect(memAuth2).toEqual(memAuth1);
  });

  it("reads CSS safe-area insets and falls back cleanly when DOM APIs are absent", async () => {
    const closeSpy = vi.fn();
    const cssValues: Record<string, string> = {
      "--safe-area-inset-top": "47px",
      "--safe-area-inset-right": "0px",
      "--safe-area-inset-bottom": "34px",
      "--safe-area-inset-left": "invalid",
    };
    const cssWin: HostWindowLike = {
      getRootCssProperty: (prop: string) => cssValues[prop] ?? "",
      close: closeSpy,
    };

    const bridge = createHostBridge({
      win: cssWin,
      nav: { userAgent: "Mozilla/5.0 Safari/605.1.15" },
    });

    expect(bridge.getSafeArea()).toEqual({
      top: 47,
      right: 0,
      bottom: 34,
      left: 0,
    });
    await expect(bridge.unlockAudio()).resolves.toBeUndefined();
    bridge.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);

    const headlessBridge = createHostBridge({ win: undefined, nav: undefined, storage: undefined });
    expect(headlessBridge.env).toBe("browser");
    expect(headlessBridge.getSafeArea()).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
  });
});
