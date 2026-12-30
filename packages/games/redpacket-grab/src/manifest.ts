import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const redpacketGrabEngineParamsSchema = z
  .object({
    tearDurationMs: z.number().int().min(700).max(2500).optional(),
  })
  .strict();

export const engineParamsSchema = redpacketGrabEngineParamsSchema;

export type RedpacketGrabEngineParams = z.infer<
  typeof redpacketGrabEngineParamsSchema
>;

export interface RedpacketGrabSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly envelopeImage: string;
  readonly sealColor: string;
}

export const DEFAULT_REDPACKET_GRAB_SKIN: RedpacketGrabSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#991B1B",
  themeBgBottom: "#450A0A",
  bgImage: "",
  centerButtonText: "拆开好礼",
  envelopeImage: "",
  sealColor: "#FACC15",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof RedpacketGrabSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_REDPACKET_GRAB_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof RedpacketGrabSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_REDPACKET_GRAB_SKIN[key];
}

export function resolveRedpacketGrabSkin(
  skin: Readonly<Record<string, string>> | undefined,
): RedpacketGrabSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    envelopeImage: pickOptImg(s, "envelopeImage"),
    sealColor: pickStr(s, "sealColor"),
  };
}

export const redpacketGrabManifest: GameEngineManifest = {
  engineId: parseEngineId("redpacket-grab"),
  name: "开年拆红包",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "六枚鎏金红封迎春悬浮，任选一枚撕开火漆印拆出惊喜好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "红包主色",
      type: "color",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "鎏金高光色",
      type: "color",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "拆红包主按钮文案",
      type: "text",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "envelopeImage",
      label: "密封红包图",
      type: "image",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.envelopeImage,
      required: false,
    },
    {
      key: "sealColor",
      label: "火漆封口金色",
      type: "color",
      defaultValue: DEFAULT_REDPACKET_GRAB_SKIN.sealColor,
      required: false,
    },
  ],
};
