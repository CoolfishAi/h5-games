import {
  GameEngineManifestSchema,
  type GameEngineManifest,
} from "@h5-games/contract";

export interface ScratchSkinConfig {
  readonly primaryColor: string;
  readonly accentColor: string;
  readonly foilColor: string;
  readonly foilText: string;
  readonly foilImage: string;
  readonly bgImage: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
}

export const DEFAULT_SCRATCH_SKIN: ScratchSkinConfig = {
  primaryColor: "#D62828",
  accentColor: "#FFD166",
  foilColor: "#C4CCD8",
  foilText: "刮开涂层赢好礼",
  foilImage: "",
  bgImage: "",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#240808",
};

export const scratchCardManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "scratch-card",
    name: "幸运刮刮乐",
    version: "1.0.0",
    description: "触感金属涂层刮刮乐，由服务端权威发奖并在刮开后揭晓结果",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 520,
    skinSlots: [
      {
        key: "primaryColor",
        label: "票面主视觉色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.primaryColor,
        description: "刮刮卡票面主色调与中奖徽章颜色",
      },
      {
        key: "accentColor",
        label: "金边点缀色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.accentColor,
        description: "票面描边、高光文字与进度条点缀色",
      },
      {
        key: "foilColor",
        label: "刮奖涂层色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.foilColor,
        description: "可刮开金属涂层底色",
      },
      {
        key: "foilText",
        label: "涂层引导文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.foilText,
        description: "印刷在金属涂层中央的提示文字",
      },
      {
        key: "foilImage",
        label: "涂层材质图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.foilImage,
        description: "可选刮奖金属涂层贴图 URL",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.bgImage,
        description: "可选 9:16 沉浸式活动舞台背景图 URL",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.themeBgTop,
        description: "活动舞台与卡片顶部渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_SCRATCH_SKIN.themeBgBottom,
        description: "活动舞台与卡片底部渐变色",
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

export function resolveScratchSkin(
  skin: Readonly<Record<string, string>>,
): ScratchSkinConfig {
  return {
    primaryColor: pickNonEmpty(
      skin,
      "primaryColor",
      pickNonEmpty(skin, "themePrimary", DEFAULT_SCRATCH_SKIN.primaryColor),
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      pickNonEmpty(skin, "themeSecondary", DEFAULT_SCRATCH_SKIN.accentColor),
    ),
    foilColor: pickNonEmpty(skin, "foilColor", DEFAULT_SCRATCH_SKIN.foilColor),
    foilText: pickNonEmpty(skin, "foilText", DEFAULT_SCRATCH_SKIN.foilText),
    foilImage: pickNonEmpty(skin, "foilImage", DEFAULT_SCRATCH_SKIN.foilImage),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_SCRATCH_SKIN.bgImage),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_SCRATCH_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_SCRATCH_SKIN.themeBgBottom,
    ),
  };
}
