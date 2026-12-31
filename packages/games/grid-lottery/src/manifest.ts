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
const THREE_DIGIT_HEX_COLOR = /^#[0-9a-fA-F]{3}$/;
const LIGHT_SURFACE_INK = "#F8FAFC";
const DARK_SURFACE_INK = "#4A1515";
const PURE_LIGHT_INK = "#FFFFFF";
const PURE_DARK_INK = "#000000";
const WCAG_AA_TEXT_RATIO = 4.5;

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface GridSurfaceInk {
  readonly textColor: string;
  readonly textShadow: string;
  readonly isDarkSurface: boolean;
}

export function withHexAlpha(color: string, hexAlpha: string): string {
  const trimmed = color.trim();
  if (SIX_DIGIT_HEX_COLOR.test(trimmed)) {
    return `${trimmed}${hexAlpha}`;
  }
  if (THREE_DIGIT_HEX_COLOR.test(trimmed)) {
    const r = trimmed.slice(1, 2);
    const g = trimmed.slice(2, 3);
    const b = trimmed.slice(3, 4);
    return `#${r}${r}${g}${g}${b}${b}${hexAlpha}`;
  }
  return color;
}

export function parseHexRgb(color: string): RgbColor | null {
  const trimmed = color.trim();
  if (SIX_DIGIT_HEX_COLOR.test(trimmed)) {
    return {
      r: Number.parseInt(trimmed.slice(1, 3), 16),
      g: Number.parseInt(trimmed.slice(3, 5), 16),
      b: Number.parseInt(trimmed.slice(5, 7), 16),
    };
  }
  if (THREE_DIGIT_HEX_COLOR.test(trimmed)) {
    const rHex = trimmed.slice(1, 2);
    const gHex = trimmed.slice(2, 3);
    const bHex = trimmed.slice(3, 4);
    return {
      r: Number.parseInt(`${rHex}${rHex}`, 16),
      g: Number.parseInt(`${gHex}${gHex}`, 16),
      b: Number.parseInt(`${bHex}${bHex}`, 16),
    };
  }
  return null;
}

export function compositeHexOver(
  fgColor: string,
  alpha: number,
  bgColor: string,
): string {
  const fg = parseHexRgb(fgColor);
  const bg = parseHexRgb(bgColor);
  if (fg === null || bg === null) {
    return fgColor;
  }
  const a = Math.max(0, Math.min(1, alpha));
  const toHex = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  const r = fg.r * a + bg.r * (1 - a);
  const g = fg.g * a + bg.g * (1 - a);
  const b = fg.b * a + bg.b * (1 - a);
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function linearizeSrgbChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function getRelativeLuminance(color: string): number | null {
  const rgb = parseHexRgb(color);
  if (rgb === null) {
    return null;
  }
  const r = linearizeSrgbChannel(rgb.r);
  const g = linearizeSrgbChannel(rgb.g);
  const b = linearizeSrgbChannel(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(fg: string, bg: string): number | null {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  if (l1 === null || l2 === null) {
    return null;
  }
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function resolveGridSurfaceInk(surfaceColor: string): GridSurfaceInk {
  const lightRatio = getContrastRatio(LIGHT_SURFACE_INK, surfaceColor);
  const darkRatio = getContrastRatio(DARK_SURFACE_INK, surfaceColor);
  if (lightRatio === null || darkRatio === null) {
    return {
      textColor: DARK_SURFACE_INK,
      textShadow: "none",
      isDarkSurface: false,
    };
  }
  if (lightRatio >= darkRatio && lightRatio >= WCAG_AA_TEXT_RATIO) {
    return {
      textColor: LIGHT_SURFACE_INK,
      textShadow: "0 1px 2px rgba(0, 0, 0, 0.45)",
      isDarkSurface: true,
    };
  }
  if (darkRatio >= WCAG_AA_TEXT_RATIO) {
    return {
      textColor: DARK_SURFACE_INK,
      textShadow: "none",
      isDarkSurface: false,
    };
  }
  const pureLightRatio = getContrastRatio(PURE_LIGHT_INK, surfaceColor) ?? 0;
  const pureDarkRatio = getContrastRatio(PURE_DARK_INK, surfaceColor) ?? 0;
  if (pureLightRatio >= pureDarkRatio) {
    return {
      textColor: PURE_LIGHT_INK,
      textShadow: "0 1px 2px rgba(0, 0, 0, 0.45)",
      isDarkSurface: true,
    };
  }
  return {
    textColor: PURE_DARK_INK,
    textShadow: "none",
    isDarkSurface: false,
  };
}

export function resolveGridSubtitleColor(
  preferredColor: string,
  accentColor: string,
  surfaceColor: string,
): string {
  const preferredRatio = getContrastRatio(preferredColor, surfaceColor);
  if (preferredRatio !== null && preferredRatio >= WCAG_AA_TEXT_RATIO) {
    return preferredColor;
  }
  const accentRatio = getContrastRatio(accentColor, surfaceColor);
  if (accentRatio !== null && accentRatio >= WCAG_AA_TEXT_RATIO) {
    return accentColor;
  }
  return resolveGridSurfaceInk(surfaceColor).textColor;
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
