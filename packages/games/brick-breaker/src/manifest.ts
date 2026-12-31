import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const brickBreakerEngineParamsSchema = z
  .object({
    brickPoints: z.number().int().min(5).max(25).optional(),
    goldBrickPoints: z.number().int().min(15).max(45).optional(),
    ballSpeed: z.number().int().min(280).max(560).optional(),
  })
  .strict();

export const engineParamsSchema = brickBreakerEngineParamsSchema;

export type BrickBreakerEngineParams = z.infer<
  typeof brickBreakerEngineParamsSchema
>;

export interface BrickBreakerSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly orbImage: string;
  readonly paddleColor: string;
  readonly brickAccent: string;
}

export const DEFAULT_BRICK_BREAKER_SKIN: BrickBreakerSkinConfig = {
  themePrimary: "#A855F7",
  accentColor: "#FACC15",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#090D1F",
  bgImage: "",
  orbImage: "",
  paddleColor: "#38BDF8",
  brickAccent: "#A855F7",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof BrickBreakerSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_BRICK_BREAKER_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof BrickBreakerSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_BRICK_BREAKER_SKIN[key];
}

export function resolveBrickBreakerSkin(
  skin: Readonly<Record<string, string>> | undefined,
): BrickBreakerSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    orbImage: pickOptImg(s, "orbImage"),
    paddleColor: pickStr(s, "paddleColor"),
    brickAccent: pickStr(s, "brickAccent"),
  };
}

export const brickBreakerManifest: GameEngineManifest = {
  engineId: parseEngineId("brick-breaker"),
  name: "霓虹打砖块",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 霓虹打砖块，滑动挡板弹射能量球击碎砖阵冲高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "霓虹主色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "金砖高光色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.bgImage,
      required: false,
    },
    {
      key: "orbImage",
      label: "能量球贴图",
      type: "image",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.orbImage,
      required: false,
    },
    {
      key: "paddleColor",
      label: "挡板霓虹色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.paddleColor,
      required: false,
    },
    {
      key: "brickAccent",
      label: "砖块霓虹色",
      type: "color",
      defaultValue: DEFAULT_BRICK_BREAKER_SKIN.brickAccent,
      required: false,
    },
  ],
};
