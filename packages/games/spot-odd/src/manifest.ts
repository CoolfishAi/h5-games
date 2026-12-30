import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const spotOddEngineParamsSchema = z
  .object({
    roundPoints: z.number().int().min(10).max(40).optional(),
    wrongPenalty: z.number().int().min(0).max(20).optional(),
  })
  .strict();

export const engineParamsSchema = spotOddEngineParamsSchema;

export type SpotOddEngineParams = z.infer<typeof spotOddEngineParamsSchema>;

export interface SpotOddSkin {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly oddHighlightColor: string;
  readonly tile1Image: string;
  readonly tile2Image: string;
  readonly tile3Image: string;
  readonly tile4Image: string;
  readonly tile5Image: string;
  readonly tile6Image: string;
}

export const DEFAULT_SPOT_ODD_SKIN: SpotOddSkin = {
  themePrimary: "#EA580C",
  accentColor: "#FACC15",
  themeBgTop: "#312E81",
  themeBgBottom: "#1E1B4B",
  bgImage: "",
  boardBg: "#FFFBEB",
  oddHighlightColor: "#F97316",
  tile1Image: "",
  tile2Image: "",
  tile3Image: "",
  tile4Image: "",
  tile5Image: "",
  tile6Image: "",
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

export function resolveSpotOddSkin(
  overrides: Readonly<Record<string, string>> | undefined,
): SpotOddSkin {
  const s = overrides ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary", DEFAULT_SPOT_ODD_SKIN.themePrimary),
    accentColor: pickStr(s, "accentColor", DEFAULT_SPOT_ODD_SKIN.accentColor),
    themeBgTop: pickStr(s, "themeBgTop", DEFAULT_SPOT_ODD_SKIN.themeBgTop),
    themeBgBottom: pickStr(
      s,
      "themeBgBottom",
      DEFAULT_SPOT_ODD_SKIN.themeBgBottom,
    ),
    bgImage: pickOptImg(s, "bgImage"),
    boardBg: pickStr(s, "boardBg", DEFAULT_SPOT_ODD_SKIN.boardBg),
    oddHighlightColor: pickStr(
      s,
      "oddHighlightColor",
      DEFAULT_SPOT_ODD_SKIN.oddHighlightColor,
    ),
    tile1Image: pickOptImg(s, "tile1Image"),
    tile2Image: pickOptImg(s, "tile2Image"),
    tile3Image: pickOptImg(s, "tile3Image"),
    tile4Image: pickOptImg(s, "tile4Image"),
    tile5Image: pickOptImg(s, "tile5Image"),
    tile6Image: pickOptImg(s, "tile6Image"),
  };
}

export const spotOddManifest: GameEngineManifest = {
  engineId: parseEngineId("spot-odd"),
  name: "火眼金睛找不同",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "3×3 到 5×5 渐进眼力挑战，25 秒火眼金睛锁定唯一异类赢大奖",
  skinSlots: [
    { key: "themePrimary", label: "主题主色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.themePrimary, required: false },
    { key: "accentColor", label: "高亮强调色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.accentColor, required: false },
    { key: "themeBgTop", label: "背景渐变顶色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.themeBgTop, required: false },
    { key: "themeBgBottom", label: "背景渐变底色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.themeBgBottom, required: false },
    { key: "bgImage", label: "舞台背景图", type: "image", defaultValue: "", required: false },
    { key: "boardBg", label: "方阵底板色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.boardBg, required: false },
    { key: "oddHighlightColor", label: "异类微光描边色", type: "color", defaultValue: DEFAULT_SPOT_ODD_SKIN.oddHighlightColor, required: false },
    { key: "tile1Image", label: "图标 1", type: "image", defaultValue: "", required: false },
    { key: "tile2Image", label: "图标 2", type: "image", defaultValue: "", required: false },
    { key: "tile3Image", label: "图标 3", type: "image", defaultValue: "", required: false },
    { key: "tile4Image", label: "图标 4", type: "image", defaultValue: "", required: false },
    { key: "tile5Image", label: "图标 5", type: "image", defaultValue: "", required: false },
    { key: "tile6Image", label: "图标 6", type: "image", defaultValue: "", required: false },
  ],
};
