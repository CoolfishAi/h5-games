import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const memoryMatchEngineParamsSchema = z
  .object({
    pairPoints: z.number().int().min(10).max(40).optional(),
    clearBonus: z.number().int().min(20).max(100).optional(),
    peekMs: z.number().int().min(600).max(3000).optional(),
  })
  .strict();

export const engineParamsSchema = memoryMatchEngineParamsSchema;

export type MemoryMatchEngineParams = z.infer<
  typeof memoryMatchEngineParamsSchema
>;

export interface MemoryMatchSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly cardBackImage: string;
  readonly cardAccent: string;
  readonly tileImages: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
}

export const DEFAULT_MEMORY_MATCH_SKIN: MemoryMatchSkinConfig = {
  themePrimary: "#0F766E",
  accentColor: "#FACC15",
  themeBgTop: "#115E59",
  themeBgBottom: "#042F2E",
  bgImage: "",
  cardBackImage: "",
  cardAccent: "#F59E0B",
  tileImages: ["", "", "", "", "", "", "", ""],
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

export function resolveMemoryMatchSkin(
  skin: Readonly<Record<string, string>> | undefined,
): MemoryMatchSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary", DEFAULT_MEMORY_MATCH_SKIN.themePrimary),
    accentColor: pickStr(s, "accentColor", DEFAULT_MEMORY_MATCH_SKIN.accentColor),
    themeBgTop: pickStr(s, "themeBgTop", DEFAULT_MEMORY_MATCH_SKIN.themeBgTop),
    themeBgBottom: pickStr(
      s,
      "themeBgBottom",
      DEFAULT_MEMORY_MATCH_SKIN.themeBgBottom,
    ),
    bgImage: pickOptImg(s, "bgImage"),
    cardBackImage: pickOptImg(s, "cardBackImage"),
    cardAccent: pickStr(s, "cardAccent", DEFAULT_MEMORY_MATCH_SKIN.cardAccent),
    tileImages: [
      pickOptImg(s, "tile1Image"),
      pickOptImg(s, "tile2Image"),
      pickOptImg(s, "tile3Image"),
      pickOptImg(s, "tile4Image"),
      pickOptImg(s, "tile5Image"),
      pickOptImg(s, "tile6Image"),
      pickOptImg(s, "tile7Image"),
      pickOptImg(s, "tile8Image"),
    ],
  };
}

export const memoryMatchManifest: GameEngineManifest = {
  engineId: parseEngineId("memory-match"),
  name: "记忆翻翻乐",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "国潮 4×4 记忆翻牌配对挑战，开局速记牌面连消冲榜赢大奖",
  skinSlots: [
    { key: "themePrimary", label: "牌桌主色", type: "color", defaultValue: DEFAULT_MEMORY_MATCH_SKIN.themePrimary, required: false },
    { key: "accentColor", label: "鎏金高光色", type: "color", defaultValue: DEFAULT_MEMORY_MATCH_SKIN.accentColor, required: false },
    { key: "themeBgTop", label: "背景渐变顶色", type: "color", defaultValue: DEFAULT_MEMORY_MATCH_SKIN.themeBgTop, required: false },
    { key: "themeBgBottom", label: "背景渐变底色", type: "color", defaultValue: DEFAULT_MEMORY_MATCH_SKIN.themeBgBottom, required: false },
    { key: "bgImage", label: "舞台背景图", type: "image", defaultValue: "", required: false },
    { key: "cardBackImage", label: "卡牌背面纹理", type: "image", defaultValue: "", required: false },
    { key: "cardAccent", label: "卡牌描边色", type: "color", defaultValue: DEFAULT_MEMORY_MATCH_SKIN.cardAccent, required: false },
    { key: "tile1Image", label: "图标 1", type: "image", defaultValue: "", required: false },
    { key: "tile2Image", label: "图标 2", type: "image", defaultValue: "", required: false },
    { key: "tile3Image", label: "图标 3", type: "image", defaultValue: "", required: false },
    { key: "tile4Image", label: "图标 4", type: "image", defaultValue: "", required: false },
    { key: "tile5Image", label: "图标 5", type: "image", defaultValue: "", required: false },
    { key: "tile6Image", label: "图标 6", type: "image", defaultValue: "", required: false },
    { key: "tile7Image", label: "图标 7", type: "image", defaultValue: "", required: false },
    { key: "tile8Image", label: "图标 8", type: "image", defaultValue: "", required: false },
  ],
};
