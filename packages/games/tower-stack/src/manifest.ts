import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const towerStackEngineParamsSchema = z
  .object({
    stackPoints: z.number().int().min(10).max(30).optional(),
    perfectPoints: z.number().int().min(20).max(50).optional(),
    swingSpeed: z.number().int().min(120).max(360).optional(),
  })
  .strict();

export const engineParamsSchema = towerStackEngineParamsSchema;

export type TowerStackEngineParams = z.infer<
  typeof towerStackEngineParamsSchema
>;

export interface TowerStackSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly blockImage: string;
  readonly craneAccent: string;
  readonly perfectGlow: string;
}

export const DEFAULT_TOWER_STACK_SKIN: TowerStackSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE047",
  themeBgTop: "#3B0764",
  themeBgBottom: "#1E1B4B",
  bgImage: "",
  blockImage: "",
  craneAccent: "#F472B6",
  perfectGlow: "#FDE047",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof TowerStackSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_TOWER_STACK_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof TowerStackSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_TOWER_STACK_SKIN[key];
}

export function resolveTowerStackSkin(
  skin: Readonly<Record<string, string>> | undefined,
): TowerStackSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    blockImage: pickOptImg(s, "blockImage"),
    craneAccent: pickStr(s, "craneAccent"),
    perfectGlow: pickStr(s, "perfectGlow"),
  };
}

export const towerStackManifest: GameEngineManifest = {
  engineId: parseEngineId("tower-stack"),
  name: "摩天叠叠乐",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "吊臂摆动投放礼盒积木，精准居中叠塔赢完美暴击高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "积木主色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "缎带强调色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.bgImage,
      required: false,
    },
    {
      key: "blockImage",
      label: "礼盒积木图",
      type: "image",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.blockImage,
      required: false,
    },
    {
      key: "craneAccent",
      label: "吊臂强调色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.craneAccent,
      required: false,
    },
    {
      key: "perfectGlow",
      label: "完美叠放光环色",
      type: "color",
      defaultValue: DEFAULT_TOWER_STACK_SKIN.perfectGlow,
      required: false,
    },
  ],
};
