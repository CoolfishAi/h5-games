import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const luckyGuessEngineParamsSchema = z
  .object({
    winPoints: z.number().int().min(10).max(40).optional(),
    tiePoints: z.number().int().min(5).max(20).optional(),
    missPenalty: z.number().int().min(0).max(15).optional(),
  })
  .strict();

export const engineParamsSchema = luckyGuessEngineParamsSchema;

export type LuckyGuessEngineParams = z.infer<
  typeof luckyGuessEngineParamsSchema
>;

export interface LuckyGuessSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly cardBackImage: string;
  readonly tableAccent: string;
}

export const DEFAULT_LUCKY_GUESS_SKIN: LuckyGuessSkinConfig = {
  themePrimary: "#991B1B",
  accentColor: "#FACC15",
  themeBgTop: "#064E3B",
  themeBgBottom: "#111827",
  bgImage: "",
  cardBackImage: "",
  tableAccent: "#FACC15",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof LuckyGuessSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_LUCKY_GUESS_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof LuckyGuessSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_LUCKY_GUESS_SKIN[key];
}

export function resolveLuckyGuessSkin(
  skin: Readonly<Record<string, string>>,
): LuckyGuessSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    cardBackImage: pickOptImg(skin, "cardBackImage"),
    tableAccent: pickStr(skin, "tableAccent"),
  };
}

export const luckyGuessManifest: GameEngineManifest = {
  engineId: parseEngineId("lucky-guess"),
  name: "趣味猜大小",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "丝绒主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "鎏金高光色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "渐变背景顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "渐变背景底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.bgImage,
    },
    {
      key: "cardBackImage",
      label: "丝绒牌背图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.cardBackImage,
    },
    {
      key: "tableAccent",
      label: "牌桌描边金",
      type: "color",
      required: false,
      defaultValue: DEFAULT_LUCKY_GUESS_SKIN.tableAccent,
    },
  ],
};
