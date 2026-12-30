import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const matchThreeEngineParamsSchema = z
  .object({
    gridSize: z.literal(6).optional(),
    matchPoints: z.number().int().min(10).max(30).optional(),
  })
  .strict();

export const engineParamsSchema = matchThreeEngineParamsSchema;

export type MatchThreeEngineParams = z.infer<
  typeof matchThreeEngineParamsSchema
>;

export interface MatchThreeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly tile1Image: string;
  readonly tile2Image: string;
  readonly tile3Image: string;
  readonly tile4Image: string;
  readonly tile5Image: string;
}

export const DEFAULT_MATCH_THREE_SKIN: MatchThreeSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FACC15",
  themeBgTop: "#FBCFE8",
  themeBgBottom: "#A7F3D0",
  bgImage: "",
  boardBg: "rgba(255, 255, 255, 0.86)",
  tile1Image: "",
  tile2Image: "",
  tile3Image: "",
  tile4Image: "",
  tile5Image: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof MatchThreeSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_MATCH_THREE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof MatchThreeSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_MATCH_THREE_SKIN[key];
}

export function resolveMatchThreeSkin(
  skin: Readonly<Record<string, string>> | undefined,
): MatchThreeSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    boardBg: pickStr(s, "boardBg"),
    tile1Image: pickOptImg(s, "tile1Image"),
    tile2Image: pickOptImg(s, "tile2Image"),
    tile3Image: pickOptImg(s, "tile3Image"),
    tile4Image: pickOptImg(s, "tile4Image"),
    tile5Image: pickOptImg(s, "tile5Image"),
  };
}

export const matchThreeManifest: GameEngineManifest = {
  engineId: parseEngineId("match-three"),
  name: "疯狂消消乐",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 6×6 萌宠糖果三消连锁挑战，滑动交换畅快连消赢好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "糖果粉主色",
      type: "color",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "连消星光色",
      type: "color",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.bgImage,
      required: false,
    },
    {
      key: "boardBg",
      label: "棋盘底色",
      type: "color",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.boardBg,
      required: false,
    },
    {
      key: "tile1Image",
      label: "方块 1（萌兔）",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.tile1Image,
      required: false,
    },
    {
      key: "tile2Image",
      label: "方块 2（小鸡）",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.tile2Image,
      required: false,
    },
    {
      key: "tile3Image",
      label: "方块 3（熊猫）",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.tile3Image,
      required: false,
    },
    {
      key: "tile4Image",
      label: "方块 4（萌猫）",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.tile4Image,
      required: false,
    },
    {
      key: "tile5Image",
      label: "方块 5（星糖）",
      type: "image",
      defaultValue: DEFAULT_MATCH_THREE_SKIN.tile5Image,
      required: false,
    },
  ],
};
