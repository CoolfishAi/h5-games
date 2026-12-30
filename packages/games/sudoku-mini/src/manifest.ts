import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const sudokuMiniEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = sudokuMiniEngineParamsSchema;
export type SudokuMiniEngineParams = z.infer<typeof sudokuMiniEngineParamsSchema>;

export interface SudokuMiniSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_SUDOKU_MINI_SKIN: SudokuMiniSkinConfig = {
  themePrimary: "#3B82F6",
  accentColor: "#FACC15",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#0B1120",
  bgImage: "/assets/nano-banana/sudoku-mini-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveSudokuMiniSkin(skin: Readonly<Record<string, string>>): SudokuMiniSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SUDOKU_MINI_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SUDOKU_MINI_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SUDOKU_MINI_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SUDOKU_MINI_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_SUDOKU_MINI_SKIN.bgImage,
  };
}

export const sudokuMiniManifest: GameEngineManifest = {
  engineId: parseEngineId("sudoku-mini"),
  name: "极速迷你数独",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "4×4 极速数独连闯，填满行列宫不重复满 50 分抽奖",
  display: { badgeLabel: "4×4数独" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#3B82F6" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B1120" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/sudoku-mini-stage-bg.jpg" },
  ],
};
