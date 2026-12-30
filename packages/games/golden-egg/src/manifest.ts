import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const goldenEggEngineParamsSchema = z
  .object({
    eggCount: z.number().int().min(3).max(6).optional(),
    crackDurationMs: z.number().int().min(400).max(4000).optional(),
  })
  .strict();

export type GoldenEggEngineParams = z.infer<typeof goldenEggEngineParamsSchema>;
export const engineParamsSchema = goldenEggEngineParamsSchema;

export interface GoldenEggSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly eggImage: string;
  readonly eggCrackedImage: string;
  readonly hammerImage: string;
}

export const DEFAULT_GOLDEN_EGG_SKIN: GoldenEggSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FBBF24",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0708",
  centerButtonText: "挥锤砸金蛋",
  bgImage: "",
  eggImage: "",
  eggCrackedImage: "",
  hammerImage: "",
};

export const goldenEggManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "golden-egg",
    name: "幸运砸金蛋",
    version: "1.0.0",
    description: "经典金锤砸金蛋互动抽奖引擎，由服务端权威发奖并触发金光破壳揭晓",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 750,
    display: {
      badgeLabel: "经典砸金蛋引擎",
      icon: "🥚",
      accent: "linear-gradient(135deg, #B91C1C 0%, #F59E0B 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主视觉色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.themePrimary,
        description: "台座主色与交互高亮主色",
      },
      {
        key: "accentColor",
        label: "点缀金色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.accentColor,
        description: "金光射线、金蛋边框与铭牌点缀色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.themeBgTop,
        description: "无背景图时的顶部舞台渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.themeBgBottom,
        description: "无背景图时的底部舞台渐变色",
      },
      {
        key: "centerButtonText",
        label: "抽奖按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.centerButtonText,
        description: "页面底部主抽奖按钮文案",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.bgImage,
        description: "可选 9:16 沉浸式舞台背景图 URL",
      },
      {
        key: "eggImage",
        label: "完整金蛋贴图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.eggImage,
        description: "透明底未砸开金蛋 PNG URL",
      },
      {
        key: "eggCrackedImage",
        label: "破壳金蛋贴图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.eggCrackedImage,
        description: "透明底碎裂爆奖金蛋 PNG URL",
      },
      {
        key: "hammerImage",
        label: "金锤贴图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GOLDEN_EGG_SKIN.hammerImage,
        description: "透明底金锤道具 PNG URL",
      },
    ],
  });

function pickNonEmpty(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveGoldenEggSkin(
  skin: Readonly<Record<string, string>>,
): GoldenEggSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_GOLDEN_EGG_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_GOLDEN_EGG_SKIN.accentColor,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_GOLDEN_EGG_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_GOLDEN_EGG_SKIN.themeBgBottom,
    ),
    centerButtonText: pickNonEmpty(
      skin,
      "centerButtonText",
      DEFAULT_GOLDEN_EGG_SKIN.centerButtonText,
    ),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_GOLDEN_EGG_SKIN.bgImage),
    eggImage: pickNonEmpty(skin, "eggImage", DEFAULT_GOLDEN_EGG_SKIN.eggImage),
    eggCrackedImage: pickNonEmpty(
      skin,
      "eggCrackedImage",
      DEFAULT_GOLDEN_EGG_SKIN.eggCrackedImage,
    ),
    hammerImage: pickNonEmpty(
      skin,
      "hammerImage",
      DEFAULT_GOLDEN_EGG_SKIN.hammerImage,
    ),
  };
}
