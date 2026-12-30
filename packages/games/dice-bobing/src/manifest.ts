import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const diceBobingEngineParamsSchema = z
  .object({
    rollDurationMs: z.number().int().min(900).max(3500).optional(),
  })
  .strict();

export const engineParamsSchema = diceBobingEngineParamsSchema;

export type DiceBobingEngineParams = z.infer<
  typeof diceBobingEngineParamsSchema
>;

export interface DiceBobingSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly bowlImage: string;
}

export const DEFAULT_DICE_BOBING_SKIN: DiceBobingSkinConfig = {
  themePrimary: "#C81E1E",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#240707",
  centerButtonText: "掷骰博状元",
  bgImage: "",
  bowlImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof DiceBobingSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_DICE_BOBING_SKIN[key];
}

export function resolveDiceBobingSkin(
  skin: Readonly<Record<string, string>>,
): DiceBobingSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    centerButtonText: pickStr(skin, "centerButtonText"),
    bgImage:
      "bgImage" in skin
        ? (skin["bgImage"]?.trim() ?? "")
        : DEFAULT_DICE_BOBING_SKIN.bgImage,
    bowlImage:
      "bowlImage" in skin
        ? (skin["bowlImage"]?.trim() ?? "")
        : DEFAULT_DICE_BOBING_SKIN.bowlImage,
  };
}

export const diceBobingManifest: GameEngineManifest = {
  engineId: parseEngineId("dice-bobing"),
  name: "幸运博饼掷骰",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 900,
  skinSlots: [
    {
      key: "themePrimary",
      label: "博饼红主色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "状元流金色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.themeBgBottom,
    },
    {
      key: "centerButtonText",
      label: "掷骰按钮文案",
      type: "text",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.centerButtonText,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.bgImage,
    },
    {
      key: "bowlImage",
      label: "博饼瓷碗图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_DICE_BOBING_SKIN.bowlImage,
    },
  ],
};
