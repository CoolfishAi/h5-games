import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const colorFloodEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = colorFloodEngineParamsSchema;
export type ColorFloodEngineParams = z.infer<typeof colorFloodEngineParamsSchema>;

export interface ColorFloodSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_COLOR_FLOOD_SKIN: ColorFloodSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FACC15",
  themeBgTop: "#4C1D95",
  themeBgBottom: "#0F172A",
  bgImage: "/assets/nano-banana/color-flood-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveColorFloodSkin(skin: Readonly<Record<string, string>>): ColorFloodSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_COLOR_FLOOD_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_COLOR_FLOOD_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_COLOR_FLOOD_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_COLOR_FLOOD_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_COLOR_FLOOD_SKIN.bgImage,
  };
}

export const colorFloodManifest: GameEngineManifest = {
  engineId: parseEngineId("color-flood"),
  name: "色彩漫延领主",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "6×6 宝石染色策略，步数内统一全盘色块满 50 分抽奖",
  display: { badgeLabel: "染色策略" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#4C1D95" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/color-flood-stage-bg.jpg" },
  ],
};
