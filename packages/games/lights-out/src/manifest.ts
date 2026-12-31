import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const lightsOutEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = lightsOutEngineParamsSchema;
export type LightsOutEngineParams = z.infer<typeof lightsOutEngineParamsSchema>;

export interface LightsOutSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_LIGHTS_OUT_SKIN: LightsOutSkinConfig = {
  themePrimary: "#F59E0B",
  accentColor: "#38BDF8",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#070B1E",
  bgImage: "/assets/nano-banana/lights-out-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveLightsOutSkin(skin: Readonly<Record<string, string>>): LightsOutSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_LIGHTS_OUT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_LIGHTS_OUT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_LIGHTS_OUT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_LIGHTS_OUT_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_LIGHTS_OUT_SKIN.bgImage,
  };
}

export const lightsOutManifest: GameEngineManifest = {
  engineId: parseEngineId("lights-out"),
  name: "霓虹点灯大师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "轻触切换十字相邻霓虹灯泡，点亮全部灯珠满 50 分抽奖",
  display: { badgeLabel: "点灯益智" },
  skinSlots: [
    { key: "themePrimary", label: "霓虹主光色", type: "color", required: true, defaultValue: "#F59E0B" },
    { key: "accentColor", label: "高亮电光蓝", type: "color", required: true, defaultValue: "#38BDF8" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#070B1E" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/lights-out-stage-bg.jpg" },
  ],
};
