import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const gridEngineParamsSchema = z
  .object({
    variant: z.enum(["nine_grid", "blind_box"]).optional(),
  })
  .strict();

export type GridEngineParamsInput = z.infer<typeof gridEngineParamsSchema>;
export const engineParamsSchema = gridEngineParamsSchema;

export interface GridSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly cellBg: string;
  readonly activeGlowColor: string;
  readonly centerButtonText: string;
  readonly boxImage: string;
  readonly bgImage: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
}

export const DEFAULT_GRID_SKIN: GridSkinConfig = {
  themePrimary: "#E63946",
  accentColor: "#FFD166",
  cellBg: "#FFF7ED",
  activeGlowColor: "#F59E0B",
  centerButtonText: "立即抽奖",
  boxImage: "",
  bgImage: "",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0808",
};

export const gridLotteryManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "grid-lottery",
    name: "九宫格盲盒抽奖",
    version: "1.0.0",
    description:
      "经典九宫格跑马灯与九格盲盒抽奖引擎，由服务端权威决策奖品并精准停位揭晓",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 750,
    display: {
      badgeLabel: "九宫格 / 盲盒双态引擎",
      icon: "🎁",
      accent: "linear-gradient(135deg, #B91C1C 0%, #D97706 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主视觉色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.themePrimary,
        description: "中心抽奖按钮与盲盒主色调",
      },
      {
        key: "accentColor",
        label: "点缀金色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.accentColor,
        description: "边框描边、灯珠与重点装饰色",
      },
      {
        key: "cellBg",
        label: "奖品格底色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.cellBg,
        description: "九宫格奖品卡片与揭晓卡背景色",
      },
      {
        key: "activeGlowColor",
        label: "高亮光晕色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.activeGlowColor,
        description: "跑马灯追逐高亮与中奖格光效色",
      },
      {
        key: "centerButtonText",
        label: "中心按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.centerButtonText,
        description: "九宫格中心抽奖按钮文字（建议2-4字）",
      },
      {
        key: "boxImage",
        label: "盲盒封面图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.boxImage,
        description: "盲盒模式下单个未开启盲盒贴图 URL",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.bgImage,
        description: "可选 9:16 沉浸式活动舞台背景图 URL",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.themeBgTop,
        description: "舞台顶部背景渐变起始色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_GRID_SKIN.themeBgBottom,
        description: "舞台底部背景渐变结束色",
      },
    ],
  });

const SIX_DIGIT_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function withHexAlpha(color: string, hexAlpha: string): string {
  return SIX_DIGIT_HEX_COLOR.test(color) ? `${color}${hexAlpha}` : color;
}

function pickNonEmpty(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveGridSkin(
  skin: Readonly<Record<string, string>>,
): GridSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_GRID_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_GRID_SKIN.accentColor,
    ),
    cellBg: pickNonEmpty(skin, "cellBg", DEFAULT_GRID_SKIN.cellBg),
    activeGlowColor: pickNonEmpty(
      skin,
      "activeGlowColor",
      DEFAULT_GRID_SKIN.activeGlowColor,
    ),
    centerButtonText: pickNonEmpty(
      skin,
      "centerButtonText",
      DEFAULT_GRID_SKIN.centerButtonText,
    ),
    boxImage: pickNonEmpty(skin, "boxImage", DEFAULT_GRID_SKIN.boxImage),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_GRID_SKIN.bgImage),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_GRID_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_GRID_SKIN.themeBgBottom,
    ),
  };
}
