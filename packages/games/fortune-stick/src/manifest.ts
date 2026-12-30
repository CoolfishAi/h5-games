import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const fortuneStickEngineParamsSchema = z
  .object({
    shakeDurationMs: z.number().int().min(800).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = fortuneStickEngineParamsSchema;

export type FortuneStickEngineParams = z.infer<
  typeof fortuneStickEngineParamsSchema
>;

export interface FortuneStickSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly cylinderImage: string;
  readonly stickImage: string;
}

export const DEFAULT_FORTUNE_STICK_SKIN: FortuneStickSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FDE047",
  themeBgTop: "#B91C1C",
  themeBgBottom: "#450A0A",
  centerButtonText: "摇一摇求上上签",
  bgImage: "",
  cylinderImage: "",
  stickImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof FortuneStickSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_FORTUNE_STICK_SKIN[key];
}

export function resolveFortuneStickSkin(
  skin: Readonly<Record<string, string>>,
): FortuneStickSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    centerButtonText: pickStr(skin, "centerButtonText"),
    bgImage:
      "bgImage" in skin
        ? (skin["bgImage"]?.trim() ?? "")
        : DEFAULT_FORTUNE_STICK_SKIN.bgImage,
    cylinderImage:
      "cylinderImage" in skin
        ? (skin["cylinderImage"]?.trim() ?? "")
        : DEFAULT_FORTUNE_STICK_SKIN.cylinderImage,
    stickImage:
      "stickImage" in skin
        ? (skin["stickImage"]?.trim() ?? "")
        : DEFAULT_FORTUNE_STICK_SKIN.stickImage,
  };
}

export const fortuneStickManifest: GameEngineManifest = {
  engineId: parseEngineId("fortune-stick"),
  name: "幸运上上签",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 900,
  skinSlots: [
    {
      key: "themePrimary",
      label: "朱红主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "签文金边色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.themeBgBottom,
    },
    {
      key: "centerButtonText",
      label: "摇签按钮文案",
      type: "text",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.centerButtonText,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.bgImage,
    },
    {
      key: "cylinderImage",
      label: "国风签筒图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.cylinderImage,
    },
    {
      key: "stickImage",
      label: "幸运签图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_FORTUNE_STICK_SKIN.stickImage,
    },
  ],
};
