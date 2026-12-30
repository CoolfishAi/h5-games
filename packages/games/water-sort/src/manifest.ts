import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const waterSortEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = waterSortEngineParamsSchema;
export type WaterSortEngineParams = z.infer<typeof waterSortEngineParamsSchema>;

export interface WaterSortSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_WATER_SORT_SKIN: WaterSortSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#A78BFA",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#0F172A",
  bgImage: "/assets/nano-banana/water-sort-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveWaterSortSkin(skin: Readonly<Record<string, string>>): WaterSortSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_WATER_SORT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_WATER_SORT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_WATER_SORT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_WATER_SORT_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_WATER_SORT_SKIN.bgImage,
  };
}

export const waterSortManifest: GameEngineManifest = {
  engineId: parseEngineId("water-sort"),
  name: "魔药倒水排序",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "轻触试管倾倒同色魔药，凑满一管赢高分满 50 分抽奖",
  display: { badgeLabel: "益智排序" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#A78BFA" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/water-sort-stage-bg.jpg" },
  ],
};
