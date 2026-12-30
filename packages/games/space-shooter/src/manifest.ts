import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const spaceShooterEngineParamsSchema = z
  .object({
    enemyPoints: z.number().int().min(5).max(25).optional(),
    bossPoints: z.number().int().min(20).max(50).optional(),
    hitPenalty: z.number().int().min(5).max(30).optional(),
  })
  .strict();

export const engineParamsSchema = spaceShooterEngineParamsSchema;

export type SpaceShooterEngineParams = z.infer<
  typeof spaceShooterEngineParamsSchema
>;

export interface SpaceShooterSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly shipImage: string;
  readonly enemyImage: string;
  readonly bossImage: string;
  readonly laserColor: string;
}

export const DEFAULT_SPACE_SHOOTER_SKIN: SpaceShooterSkinConfig = {
  themePrimary: "#3B82F6",
  accentColor: "#FACC15",
  themeBgTop: "#0F172A",
  themeBgBottom: "#020617",
  bgImage: "",
  shipImage: "",
  enemyImage: "",
  bossImage: "",
  laserColor: "#38BDF8",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof SpaceShooterSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_SPACE_SHOOTER_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof SpaceShooterSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_SPACE_SHOOTER_SKIN[key];
}

export function resolveSpaceShooterSkin(
  skin: Readonly<Record<string, string>> | undefined,
): SpaceShooterSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    shipImage: pickOptImg(s, "shipImage"),
    enemyImage: pickOptImg(s, "enemyImage"),
    bossImage: pickOptImg(s, "bossImage"),
    laserColor: pickStr(s, "laserColor"),
  };
}

export const spaceShooterManifest: GameEngineManifest = {
  engineId: parseEngineId("space-shooter"),
  name: "星际打飞机",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "拖动星际战机自动连射激光，击毁无人机与黄金母舰冲高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "星际主色",
      type: "color",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "母舰金光色",
      type: "color",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.bgImage,
      required: false,
    },
    {
      key: "shipImage",
      label: "玩家战机图",
      type: "image",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.shipImage,
      required: false,
    },
    {
      key: "enemyImage",
      label: "敌方无人机图",
      type: "image",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.enemyImage,
      required: false,
    },
    {
      key: "bossImage",
      label: "黄金母舰图",
      type: "image",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.bossImage,
      required: false,
    },
    {
      key: "laserColor",
      label: "激光束颜色",
      type: "color",
      defaultValue: DEFAULT_SPACE_SHOOTER_SKIN.laserColor,
      required: false,
    },
  ],
};
