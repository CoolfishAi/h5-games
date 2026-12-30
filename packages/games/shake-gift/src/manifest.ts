import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const shakeGiftEngineParamsSchema = z
  .object({
    shakeDurationMs: z.number().int().min(700).max(3000).optional(),
  })
  .strict();

export const engineParamsSchema = shakeGiftEngineParamsSchema;

export type ShakeGiftEngineParams = z.infer<typeof shakeGiftEngineParamsSchema>;

export interface ShakeGiftSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly giftBoxImage: string;
}

export const DEFAULT_SHAKE_GIFT_SKIN: ShakeGiftSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FDE047",
  themeBgTop: "#9D174D",
  themeBgBottom: "#3B0726",
  centerButtonText: "摇一摇抽好礼",
  bgImage: "",
  giftBoxImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof ShakeGiftSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_SHAKE_GIFT_SKIN[key];
}

export function resolveShakeGiftSkin(
  skin: Readonly<Record<string, string>>,
): ShakeGiftSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    centerButtonText: pickStr(skin, "centerButtonText"),
    bgImage:
      "bgImage" in skin ? (skin["bgImage"]?.trim() ?? "") : DEFAULT_SHAKE_GIFT_SKIN.bgImage,
    giftBoxImage:
      "giftBoxImage" in skin
        ? (skin["giftBoxImage"]?.trim() ?? "")
        : DEFAULT_SHAKE_GIFT_SKIN.giftBoxImage,
  };
}

export const shakeGiftManifest: GameEngineManifest = {
  engineId: parseEngineId("shake-gift"),
  name: "摇一摇送好礼",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 900,
  skinSlots: [
    {
      key: "themePrimary",
      label: "派对主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "礼盒高光色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.themeBgBottom,
    },
    {
      key: "centerButtonText",
      label: "摇礼按钮文案",
      type: "text",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.centerButtonText,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.bgImage,
    },
    {
      key: "giftBoxImage",
      label: "主礼盒精灵图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_SHAKE_GIFT_SKIN.giftBoxImage,
    },
  ],
};
