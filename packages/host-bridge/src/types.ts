import type {
  ActivityId,
  HostEnv,
  ParticipantId,
} from "@h5-games/contract";

export interface HostCapabilities {
  readonly nativeAuth: boolean;
  readonly share: boolean;
  readonly followGuide: boolean;
  readonly haptic: boolean;
}

export type HostAuthResult =
  | {
      readonly kind: "token";
      readonly token: string;
      readonly channel: HostEnv;
    }
  | {
      readonly kind: "oauth_redirect";
      readonly redirectUrl: string;
    }
  | {
      readonly kind: "guest";
      readonly participantId: ParticipantId;
      readonly displayName: string;
    };

export interface SharePayload {
  readonly title: string;
  readonly description: string;
  readonly imageUrl: string;
  readonly linkUrl: string;
}

export interface SafeAreaInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface HostBridge {
  readonly env: HostEnv;
  readonly capabilities: HostCapabilities;
  authenticate(activityId: ActivityId): Promise<HostAuthResult>;
  configureShare(payload: SharePayload): Promise<void>;
  unlockAudio(): Promise<void>;
  getSafeArea(): SafeAreaInsets;
  close(): void;
}

export interface CompanyAppNativeBridge {
  getAuthToken?(activityId: string): Promise<string> | string;
  configureShare?(payload: SharePayload): Promise<void> | void;
  getSafeArea?(): Partial<SafeAreaInsets>;
  close?(): void;
}

export interface WechatJsSdk {
  ready?(callback: () => void): void;
  updateAppMessageShareData?(payload: {
    title: string;
    desc: string;
    link: string;
    imgUrl: string;
  }): void;
  updateTimelineShareData?(payload: {
    title: string;
    link: string;
    imgUrl: string;
  }): void;
  closeWindow?(): void;
}

export interface WeixinJsBridge {
  invoke?(
    api: string,
    params: Readonly<Record<string, unknown>>,
    callback?: (result: unknown) => void,
  ): void;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioContextLike {
  readonly state: string;
  resume(): Promise<void>;
  close?(): Promise<void>;
}

export type AudioContextConstructor = new () => AudioContextLike;

export interface HostWindowLike {
  readonly location?: {
    readonly href: string;
    readonly search: string;
    readonly origin: string;
  };
  readonly __COMPANY_APP_BRIDGE__?: CompanyAppNativeBridge;
  readonly wx?: WechatJsSdk;
  readonly WeixinJSBridge?: WeixinJsBridge;
  readonly AudioContext?: AudioContextConstructor;
  readonly webkitAudioContext?: AudioContextConstructor;
  getRootCssProperty?(property: string): string;
  close?(): void;
}

export interface HostNavigatorLike {
  readonly userAgent: string;
}

export interface HostRuntimeDeps {
  readonly win?: HostWindowLike;
  readonly nav?: HostNavigatorLike;
  readonly storage?: StorageLike;
  readonly oauthBaseUrls?: Partial<Record<"wechat" | "wecom", string>>;
  readonly generateGuestId?: () => string;
}

export interface HostAdapterContext {
  readonly win: HostWindowLike | undefined;
  readonly nav: HostNavigatorLike | undefined;
  readonly storage: StorageLike | undefined;
  readonly oauthBaseUrls: Partial<Record<"wechat" | "wecom", string>>;
  readonly generateGuestId: () => string;
  cachedGuestId: ParticipantId | undefined;
}

export interface HostAdapterDefinition {
  readonly env: HostEnv;
  readonly capabilities: HostCapabilities;
  readonly matches: (ctx: HostAdapterContext) => boolean;
  readonly authenticate: (
    activityId: ActivityId,
    ctx: HostAdapterContext,
  ) => Promise<HostAuthResult>;
  readonly configureShare: (
    payload: SharePayload,
    ctx: HostAdapterContext,
  ) => Promise<void>;
  readonly unlockAudio: (ctx: HostAdapterContext) => Promise<void>;
  readonly getSafeArea: (ctx: HostAdapterContext) => SafeAreaInsets;
  readonly close: (ctx: HostAdapterContext) => void;
}
