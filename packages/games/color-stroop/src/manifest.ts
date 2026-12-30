import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const colorStroopEngineParamsSchema = z
  .object({
    correctPoints: z.number().int().min(10).max(35).optional(),
    wrongPenalty: z.number().int().min(0).max(20).optional(),
  })
  .strict();

export const engineParamsSchema = colorStroopEngineParamsSchema;

export type ColorStroopEngineParams = z.infer<
  typeof colorStroopEngineParamsSchema
>;

export interface ColorStroopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly cardBg: string;
  readonly promptAccent: string;
}

export const DEFAULT_COLOR_STROOP_SKIN: ColorStroopSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#38BDF8",
  themeBgTop: "#312E81",
  themeBgBottom: "#1E1B4B",
  bgImage: "",
  cardBg: "#FFFFFF",
  promptAccent: "#EC4899",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof ColorStroopSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_COLOR_STROOP_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof ColorStroopSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_COLOR_STROOP_SKIN[key];
}

export function resolveColorStroopSkin(
  skin: Readonly<Record<string, string>>,
): ColorStroopSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    cardBg: pickStr(skin, "cardBg"),
    promptAccent: pickStr(skin, "promptAccent"),
  };
}

export const colorStroopManifest: GameEngineManifest = {
  engineId: parseEngineId("color-stroop"),
  name: "颜色大作战",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "挑战主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "高光强调色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "渐变背景顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "渐变背景底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.bgImage,
    },
    {
      key: "cardBg",
      label: "题卡底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.cardBg,
    },
    {
      key: "promptAccent",
      label: "提示高亮色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_COLOR_STROOP_SKIN.promptAccent,
    },
  ],
};
