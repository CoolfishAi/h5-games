import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const chessKnightEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = chessKnightEngineParamsSchema;
export type ChessKnightEngineParams = z.infer<typeof chessKnightEngineParamsSchema>;

export interface ChessKnightSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_CHESS_KNIGHT_SKIN: ChessKnightSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0B071E",
  bgImage: "/assets/nano-banana/chess-knight-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveChessKnightSkin(
  skin: Readonly<Record<string, string>>,
): ChessKnightSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CHESS_KNIGHT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CHESS_KNIGHT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CHESS_KNIGHT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CHESS_KNIGHT_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_CHESS_KNIGHT_SKIN.bgImage,
  };
}

export const chessKnightManifest: GameEngineManifest = {
  engineId: parseEngineId("chess-knight"),
  name: "骑士巡游夺宝",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "5×5 霓虹棋盘按日字格跃动收集皇冠，满 50 分抽奖",
  display: { badgeLabel: "骑士夺宝" },
  skinSlots: [
    { key: "themePrimary", label: "皇家紫霓虹", type: "color", required: true, defaultValue: "#7C3AED" },
    { key: "accentColor", label: "皇冠耀金色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B071E" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/chess-knight-stage-bg.jpg" },
  ],
};
