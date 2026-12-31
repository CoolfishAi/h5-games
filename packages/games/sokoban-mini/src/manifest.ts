import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const sokobanMiniEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = sokobanMiniEngineParamsSchema;
export type SokobanMiniEngineParams = z.infer<typeof sokobanMiniEngineParamsSchema>;

export interface SokobanMiniSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_SOKOBAN_MINI_SKIN: SokobanMiniSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#4ADE80",
  themeBgTop: "#451A03",
  themeBgBottom: "#170B04",
  bgImage: "/assets/nano-banana/sokoban-mini-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveSokobanMiniSkin(
  skin: Readonly<Record<string, string>>,
): SokobanMiniSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SOKOBAN_MINI_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SOKOBAN_MINI_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SOKOBAN_MINI_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SOKOBAN_MINI_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_SOKOBAN_MINI_SKIN.bgImage,
  };
}

export const sokobanMiniManifest: GameEngineManifest = {
  engineId: parseEngineId("sokoban-mini"),
  name: "迷你推箱子",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "精选 6 关 5×5 / 6×6 暖木仓库推箱闯关，支持点按滑动方向键与单步撤回，满 60 分抽奖",
  display: { badgeLabel: "迷你推箱" },
  skinSlots: [
    { key: "themePrimary", label: "暖木货箱琥珀", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "目标位翠绿色", type: "color", required: true, defaultValue: "#4ADE80" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#451A03" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#170B04" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/sokoban-mini-stage-bg.jpg" },
  ],
};
