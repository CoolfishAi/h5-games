import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const wheelEngineParamsSchema = z
  .object({
    spinDurationMs: z.number().int().positive().max(15_000).optional(),
    minSpins: z.number().int().positive().max(20).optional(),
  })
  .strict();

export type WheelEngineParams = z.infer<typeof wheelEngineParamsSchema>;
export const engineParamsSchema = wheelEngineParamsSchema;

export interface WheelSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly rimColor: string;
  readonly pointerColor: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
}

export const DEFAULT_WHEEL_SKIN: WheelSkinConfig = {
  themePrimary: "#E63946",
  accentColor: "#FFD166",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0808",
  rimColor: "#9B1C1C",
  pointerColor: "#FF9F1C",
  centerButtonText: "立即抽奖",
  bgImage: "",
};

export const wheelLotteryManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "wheel-lottery",
    name: "幸运大转盘",
    version: "1.0.0",
    description: "经典营销大转盘，由服务端权威决策奖品并精准停在对应扇区",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 750,
    display: {
      badgeLabel: "幸运大转盘引擎",
      icon: "🎡",
      accent: "linear-gradient(135deg, #DC2626 0%, #F59E0B 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主扇区色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.themePrimary,
        description: "转盘主视觉高亮扇区与主按钮颜色",
      },
      {
        key: "accentColor",
        label: "点缀金色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.accentColor,
        description: "跑马灯、高亮边框与辅助扇区颜色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.themeBgTop,
        description: "活动舞台顶部背景渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.themeBgBottom,
        description: "活动舞台底部背景渐变色",
      },
      {
        key: "rimColor",
        label: "外圈底座色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.rimColor,
        description: "转盘外圈装饰环颜色",
      },
      {
        key: "pointerColor",
        label: "指针颜色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.pointerColor,
        description: "12点方向中奖指针颜色",
      },
      {
        key: "centerButtonText",
        label: "中心按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.centerButtonText,
        description: "转盘中心抽奖按钮显示文字（建议2-4字）",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_WHEEL_SKIN.bgImage,
        description: "可选 9:16 沉浸式活动舞台背景图 URL",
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

export function resolveWheelSkin(
  skin: Readonly<Record<string, string>>,
): WheelSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_WHEEL_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_WHEEL_SKIN.accentColor,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_WHEEL_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_WHEEL_SKIN.themeBgBottom,
    ),
    rimColor: pickNonEmpty(skin, "rimColor", DEFAULT_WHEEL_SKIN.rimColor),
    pointerColor: pickNonEmpty(
      skin,
      "pointerColor",
      DEFAULT_WHEEL_SKIN.pointerColor,
    ),
    centerButtonText: pickNonEmpty(
      skin,
      "centerButtonText",
      DEFAULT_WHEEL_SKIN.centerButtonText,
    ),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_WHEEL_SKIN.bgImage),
  };
}
