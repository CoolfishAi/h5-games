import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const pianoTilesEngineParamsSchema = z
  .object({
    pointsPerTile: z.number().int().min(5).max(20).optional(),
    wrongTilePenalty: z.number().int().min(5).max(20).optional(),
  })
  .strict();

export const engineParamsSchema = pianoTilesEngineParamsSchema;

export type PianoTilesEngineParams = z.infer<
  typeof pianoTilesEngineParamsSchema
>;

export interface PianoTilesSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly tileColor: string;
  readonly wrongFlashColor: string;
}

export const DEFAULT_PIANO_TILES_SKIN: PianoTilesSkinConfig = {
  themePrimary: "#6366F1",
  accentColor: "#38BDF8",
  themeBgTop: "#C4B5FD",
  themeBgBottom: "#3B82F6",
  bgImage: "",
  tileColor: "#1E1B4B",
  wrongFlashColor: "#EF4444",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof PianoTilesSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_PIANO_TILES_SKIN[key];
}

export function resolvePianoTilesSkin(
  skin: Readonly<Record<string, string>> | undefined,
): PianoTilesSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: "bgImage" in s ? (s["bgImage"]?.trim() ?? "") : "",
    tileColor: pickStr(s, "tileColor"),
    wrongFlashColor: pickStr(s, "wrongFlashColor"),
  };
}

export const pianoTilesManifest: GameEngineManifest = {
  engineId: parseEngineId("piano-tiles"),
  name: "别踩白块儿",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 4 轨节奏音块挑战，连击黑块赢加成、避开白块抽大奖",
  skinSlots: [
    {
      key: "themePrimary",
      label: "旋律主色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "霓虹连击色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.bgImage,
      required: false,
    },
    {
      key: "tileColor",
      label: "黑块音键色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.tileColor,
      required: false,
    },
    {
      key: "wrongFlashColor",
      label: "误触警示色",
      type: "color",
      defaultValue: DEFAULT_PIANO_TILES_SKIN.wrongFlashColor,
      required: false,
    },
  ],
};
