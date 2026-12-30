import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const mathBlitzEngineParamsSchema = z
  .object({
    correctPoints: z.number().int().min(10).max(35).optional(),
    wrongPenalty: z.number().int().min(0).max(20).optional(),
  })
  .strict();

export const engineParamsSchema = mathBlitzEngineParamsSchema;

export type MathBlitzEngineParams = z.infer<typeof mathBlitzEngineParamsSchema>;

export interface MathBlitzSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly chalkAccent: string;
}

export const DEFAULT_MATH_BLITZ_SKIN: MathBlitzSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FDE047",
  themeBgTop: "#064E3B",
  themeBgBottom: "#022C22",
  bgImage: "",
  boardBg: "#064E3B",
  chalkAccent: "#FDE047",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof MathBlitzSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_MATH_BLITZ_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof MathBlitzSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_MATH_BLITZ_SKIN[key];
}

export function resolveMathBlitzSkin(
  skin: Readonly<Record<string, string>>,
): MathBlitzSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    boardBg: pickStr(skin, "boardBg"),
    chalkAccent: pickStr(skin, "chalkAccent"),
  };
}

export const mathBlitzManifest: GameEngineManifest = {
  engineId: parseEngineId("math-blitz"),
  name: "极速口算王",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "黑板主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "粉笔高光色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "渐变背景顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "渐变背景底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.bgImage,
    },
    {
      key: "boardBg",
      label: "黑板底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.boardBg,
    },
    {
      key: "chalkAccent",
      label: "算式粉笔色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_MATH_BLITZ_SKIN.chalkAccent,
    },
  ],
};
