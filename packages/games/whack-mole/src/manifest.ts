import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const whackMoleEngineParamsSchema = z
  .object({
    gridSize: z.literal(9).optional(),
    molePoints: z.number().int().min(5).max(30).optional(),
    goldenPoints: z.number().int().min(15).max(50).optional(),
    hazardPenalty: z.number().int().min(5).max(30).optional(),
    spawnIntervalMs: z.number().int().min(350).max(1200).optional(),
  })
  .strict();

export const engineParamsSchema = whackMoleEngineParamsSchema;

export type WhackMoleEngineParams = z.infer<typeof whackMoleEngineParamsSchema>;

export interface WhackMoleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly moleImage: string;
  readonly goldenMoleImage: string;
  readonly hazardMoleImage: string;
  readonly malletImage: string;
}

export const DEFAULT_WHACK_MOLE_SKIN: WhackMoleSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FACC15",
  themeBgTop: "#38BDF8",
  themeBgBottom: "#15803D",
  bgImage: "",
  moleImage: "",
  goldenMoleImage: "",
  hazardMoleImage: "",
  malletImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof WhackMoleSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_WHACK_MOLE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof WhackMoleSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_WHACK_MOLE_SKIN[key];
}

export function resolveWhackMoleSkin(
  skin: Readonly<Record<string, string>>,
): WhackMoleSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    moleImage: pickOptImg(skin, "moleImage"),
    goldenMoleImage: pickOptImg(skin, "goldenMoleImage"),
    hazardMoleImage: pickOptImg(skin, "hazardMoleImage"),
    malletImage: pickOptImg(skin, "malletImage"),
  };
}

export const whackMoleManifest: GameEngineManifest = {
  engineId: parseEngineId("whack-mole"),
  name: "欢乐打地鼠",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "草地主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "连击高光色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "天空渐变顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "草地渐变底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.bgImage,
    },
    {
      key: "moleImage",
      label: "普通地鼠精灵",
      type: "image",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.moleImage,
    },
    {
      key: "goldenMoleImage",
      label: "黄金地鼠精灵",
      type: "image",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.goldenMoleImage,
    },
    {
      key: "hazardMoleImage",
      label: "尖刺头盔地鼠",
      type: "image",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.hazardMoleImage,
    },
    {
      key: "malletImage",
      label: "卡通木锤图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_WHACK_MOLE_SKIN.malletImage,
    },
  ],
};
