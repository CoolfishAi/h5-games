import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const gomokuBlitzEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = gomokuBlitzEngineParamsSchema;
export type GomokuBlitzEngineParams = z.infer<typeof gomokuBlitzEngineParamsSchema>;

export interface GomokuBlitzSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_GOMOKU_BLITZ_SKIN: GomokuBlitzSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0B071D",
  bgImage: "/assets/nano-banana/gomoku-blitz-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveGomokuBlitzSkin(
  skin: Readonly<Record<string, string>>,
): GomokuBlitzSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_GOMOKU_BLITZ_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_GOMOKU_BLITZ_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_GOMOKU_BLITZ_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_GOMOKU_BLITZ_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_GOMOKU_BLITZ_SKIN.bgImage,
  };
}

export const gomokuBlitzManifest: GameEngineManifest = {
  engineId: parseEngineId("gomoku-blitz"),
  name: "极速五子棋",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "9×9 轻量星位棋盘挑战快节奏启发式 AI，先连五子或高连线计分，满 50 分抽奖",
  display: { badgeLabel: "极速五子" },
  skinSlots: [
    { key: "themePrimary", label: "星曜紫霓虹", type: "color", required: true, defaultValue: "#7C3AED" },
    { key: "accentColor", label: "金耀星位色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B071D" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/gomoku-blitz-stage-bg.jpg" },
  ],
};
