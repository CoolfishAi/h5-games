import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const numberSprintEngineParamsSchema = z
  .object({
    tapPoints: z.number().int().min(5).max(20).optional(),
    clearBonus: z.number().int().min(20).max(80).optional(),
    wrongPenalty: z.number().int().min(0).max(15).optional(),
  })
  .strict();

export const engineParamsSchema = numberSprintEngineParamsSchema;

export type NumberSprintEngineParams = z.infer<
  typeof numberSprintEngineParamsSchema
>;

export interface NumberSprintSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly activeTileColor: string;
  readonly doneTileColor: string;
}

export const DEFAULT_NUMBER_SPRINT_SKIN: NumberSprintSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#22C55E",
  themeBgTop: "#0F172A",
  themeBgBottom: "#1E293B",
  bgImage: "",
  boardBg: "#0F172A",
  activeTileColor: "#38BDF8",
  doneTileColor: "#22C55E",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof NumberSprintSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_NUMBER_SPRINT_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof NumberSprintSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_NUMBER_SPRINT_SKIN[key];
}

export function resolveNumberSprintSkin(
  skin: Readonly<Record<string, string>>,
): NumberSprintSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    boardBg: pickStr(skin, "boardBg"),
    activeTileColor: pickStr(skin, "activeTileColor"),
    doneTileColor: pickStr(skin, "doneTileColor"),
  };
}

export const numberSprintManifest: GameEngineManifest = {
  engineId: parseEngineId("number-sprint"),
  name: "舒尔特极速排数",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "极速主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "通关强调色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "渐变背景顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "渐变背景底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.bgImage,
    },
    {
      key: "boardBg",
      label: "棋盘底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.boardBg,
    },
    {
      key: "activeTileColor",
      label: "数字格高亮色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.activeTileColor,
    },
    {
      key: "doneTileColor",
      label: "已完成格色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_NUMBER_SPRINT_SKIN.doneTileColor,
    },
  ],
};
