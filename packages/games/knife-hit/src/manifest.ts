import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const knifeHitEngineParamsSchema = z
  .object({
    stickPoints: z.number().int().min(10).max(30).optional(),
    applePoints: z.number().int().min(20).max(50).optional(),
    clearBonus: z.number().int().min(20).max(60).optional(),
    spinSpeed: z.number().min(1).max(4).optional(),
  })
  .strict();

export const engineParamsSchema = knifeHitEngineParamsSchema;

export type KnifeHitEngineParams = z.infer<typeof knifeHitEngineParamsSchema>;

export interface KnifeHitSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly knifeImage: string;
  readonly appleImage: string;
  readonly wheelAccent: string;
}

export const DEFAULT_KNIFE_HIT_SKIN: KnifeHitSkinConfig = {
  themePrimary: "#F43F5E",
  accentColor: "#FACC15",
  themeBgTop: "#1F1133",
  themeBgBottom: "#0B0614",
  bgImage: "",
  knifeImage: "",
  appleImage: "",
  wheelAccent: "#F43F5E",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof KnifeHitSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_KNIFE_HIT_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof KnifeHitSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_KNIFE_HIT_SKIN[key];
}

export function resolveKnifeHitSkin(
  skin: Readonly<Record<string, string>> | undefined,
): KnifeHitSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    knifeImage: pickOptImg(s, "knifeImage"),
    appleImage: pickOptImg(s, "appleImage"),
    wheelAccent: pickStr(s, "wheelAccent"),
  };
}

export const knifeHitManifest: GameEngineManifest = {
  engineId: parseEngineId("knife-hit"),
  name: "见缝插针",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "旋转霓虹靶盘见缝插飞刀，削苹果暴击、连插 6 把清盘赢高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "飞刀主色",
      type: "color",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "暴击高光色",
      type: "color",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.bgImage,
      required: false,
    },
    {
      key: "knifeImage",
      label: "苦无飞刀图",
      type: "image",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.knifeImage,
      required: false,
    },
    {
      key: "appleImage",
      label: "目标苹果图",
      type: "image",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.appleImage,
      required: false,
    },
    {
      key: "wheelAccent",
      label: "靶盘霓虹色",
      type: "color",
      defaultValue: DEFAULT_KNIFE_HIT_SKIN.wheelAccent,
      required: false,
    },
  ],
};
