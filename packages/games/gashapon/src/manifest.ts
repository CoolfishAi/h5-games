import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const gashaponEngineParamsSchema = z
  .object({
    shakeDurationMs: z.number().int().min(600).max(4000).optional(),
  })
  .strict();

export type GashaponEngineParams = z.infer<typeof gashaponEngineParamsSchema>;
export const engineParamsSchema = gashaponEngineParamsSchema;

export interface GashaponSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly machineImage: string;
  readonly capsuleImage: string;
}

export const DEFAULT_GASHAPON_SKIN: GashaponSkinConfig = {
  themePrimary: "#FB7185",
  accentColor: "#FBBF24",
  themeBgTop: "#BAE6FD",
  themeBgBottom: "#FBCFE8",
  centerButtonText: "扭动开关抽好礼",
  bgImage: "",
  machineImage: "",
  capsuleImage: "",
};

export const gashaponManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "gashapon",
    name: "幸运扭蛋机",
    version: "1.0.0",
    description: "潮玩糖果扭蛋机互动抽奖引擎，旋钮摇蛋掉落开奖，由服务端权威发奖",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 750,
    display: {
      badgeLabel: "糖果扭蛋机引擎",
      icon: "🎰",
      accent: "linear-gradient(135deg, #FB7185 0%, #38BDF8 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "机身主色调",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.themePrimary,
        description: "扭蛋机机身与开关主视觉色",
      },
      {
        key: "accentColor",
        label: "点缀金黄色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.accentColor,
        description: "机身金边、旋钮高亮与开奖光晕色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.themeBgTop,
        description: "无背景图时的顶部天空渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.themeBgBottom,
        description: "无背景图时的底部地面渐变色",
      },
      {
        key: "centerButtonText",
        label: "抽奖按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.centerButtonText,
        description: "页面底部主扭蛋按钮文案",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.bgImage,
        description: "可选 9:16 沉浸式游乐园舞台背景图 URL",
      },
      {
        key: "machineImage",
        label: "机身自定义图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.machineImage,
        description: "可选机身贴图覆盖 URL（留空使用内置糖果机身）",
      },
      {
        key: "capsuleImage",
        label: "扭蛋球贴图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GASHAPON_SKIN.capsuleImage,
        description: "透明底扭蛋球 PNG URL",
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

export function resolveGashaponSkin(
  skin: Readonly<Record<string, string>>,
): GashaponSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_GASHAPON_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_GASHAPON_SKIN.accentColor,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_GASHAPON_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_GASHAPON_SKIN.themeBgBottom,
    ),
    centerButtonText: pickNonEmpty(
      skin,
      "centerButtonText",
      DEFAULT_GASHAPON_SKIN.centerButtonText,
    ),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_GASHAPON_SKIN.bgImage),
    machineImage: pickNonEmpty(
      skin,
      "machineImage",
      DEFAULT_GASHAPON_SKIN.machineImage,
    ),
    capsuleImage: pickNonEmpty(
      skin,
      "capsuleImage",
      DEFAULT_GASHAPON_SKIN.capsuleImage,
    ),
  };
}
