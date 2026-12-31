import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const bridgesHashiEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = bridgesHashiEngineParamsSchema;
export type BridgesHashiEngineParams = z.infer<typeof bridgesHashiEngineParamsSchema>;

export interface BridgesHashiSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_BRIDGES_HASHI_SKIN: BridgesHashiSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FACC15",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#06192C",
  bgImage: "/assets/nano-banana/bridges-hashi-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveBridgesHashiSkin(
  skin: Readonly<Record<string, string>>,
): BridgesHashiSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BRIDGES_HASHI_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BRIDGES_HASHI_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BRIDGES_HASHI_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BRIDGES_HASHI_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_BRIDGES_HASHI_SKIN.bgImage,
  };
}

export const bridgesHashiManifest: GameEngineManifest = {
  engineId: parseEngineId("bridges-hashi"),
  name: "孤岛连桥解谜",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "5×5 碧海群岛数桥解谜，精准搭建单双跨海桥连通全部岛屿且不交叉，满 60 分抽奖",
  display: { badgeLabel: "孤岛连桥" },
  skinSlots: [
    { key: "themePrimary", label: "碧海天青蓝", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "航标鎏金色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#06192C" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/bridges-hashi-stage-bg.jpg" },
  ],
};
