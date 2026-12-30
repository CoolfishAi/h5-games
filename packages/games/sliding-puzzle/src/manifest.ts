import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const slidingPuzzleEngineParamsSchema = z
  .object({
    clearPoints: z.number().int().min(40).max(200).optional(),
    shuffleSteps: z.number().int().min(8).max(40).optional(),
  })
  .strict();

export const engineParamsSchema = slidingPuzzleEngineParamsSchema;

export type SlidingPuzzleEngineParams = z.infer<
  typeof slidingPuzzleEngineParamsSchema
>;

export interface SlidingPuzzleSkin {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly puzzleImage: string;
  readonly boardBg: string;
}

export const DEFAULT_SLIDING_PUZZLE_SKIN: SlidingPuzzleSkin = {
  themePrimary: "#D97706",
  accentColor: "#F59E0B",
  themeBgTop: "#78350F",
  themeBgBottom: "#29150A",
  bgImage: "",
  puzzleImage: "",
  boardBg: "#FFFBEB",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : fallback;
}

function pickOptImg(skin: Readonly<Record<string, string>>, key: string): string {
  return key in skin ? (skin[key]?.trim() ?? "") : "";
}

export function resolveSlidingPuzzleSkin(
  overrides: Readonly<Record<string, string>> | undefined,
): SlidingPuzzleSkin {
  const s = overrides ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary", DEFAULT_SLIDING_PUZZLE_SKIN.themePrimary),
    accentColor: pickStr(s, "accentColor", DEFAULT_SLIDING_PUZZLE_SKIN.accentColor),
    themeBgTop: pickStr(s, "themeBgTop", DEFAULT_SLIDING_PUZZLE_SKIN.themeBgTop),
    themeBgBottom: pickStr(
      s,
      "themeBgBottom",
      DEFAULT_SLIDING_PUZZLE_SKIN.themeBgBottom,
    ),
    bgImage: pickOptImg(s, "bgImage"),
    puzzleImage: pickOptImg(s, "puzzleImage"),
    boardBg: pickStr(s, "boardBg", DEFAULT_SLIDING_PUZZLE_SKIN.boardBg),
  };
}

export const slidingPuzzleManifest: GameEngineManifest = {
  engineId: parseEngineId("sliding-puzzle"),
  name: "极速九宫拼图",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 3×3 九宫格滑动还原原画，归位计分整幅冲榜赢大奖",
  skinSlots: [
    { key: "themePrimary", label: "主题主色", type: "color", defaultValue: DEFAULT_SLIDING_PUZZLE_SKIN.themePrimary, required: false },
    { key: "accentColor", label: "高亮强调色", type: "color", defaultValue: DEFAULT_SLIDING_PUZZLE_SKIN.accentColor, required: false },
    { key: "themeBgTop", label: "背景渐变顶色", type: "color", defaultValue: DEFAULT_SLIDING_PUZZLE_SKIN.themeBgTop, required: false },
    { key: "themeBgBottom", label: "背景渐变底色", type: "color", defaultValue: DEFAULT_SLIDING_PUZZLE_SKIN.themeBgBottom, required: false },
    { key: "bgImage", label: "舞台背景图", type: "image", defaultValue: "", required: false },
    { key: "puzzleImage", label: "九宫格拼图原画", type: "image", defaultValue: "", required: false },
    { key: "boardBg", label: "木框底板色", type: "color", defaultValue: DEFAULT_SLIDING_PUZZLE_SKIN.boardBg, required: false },
  ],
};
