import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const balloonPopEngineParamsSchema = z
  .object({
    normalPoints: z.number().int().min(5).max(25).optional(),
    starPoints: z.number().int().min(15).max(45).optional(),
    hazardPenalty: z.number().int().min(5).max(30).optional(),
    spawnIntervalMs: z.number().int().min(320).max(1000).optional(),
  })
  .strict();

export const engineParamsSchema = balloonPopEngineParamsSchema;

export type BalloonPopEngineParams = z.infer<
  typeof balloonPopEngineParamsSchema
>;

export interface BalloonPopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly balloonImage: string;
  readonly starBalloonImage: string;
  readonly hazardBalloonImage: string;
}

export const DEFAULT_BALLOON_POP_SKIN: BalloonPopSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FACC15",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#090A1A",
  bgImage: "",
  balloonImage: "",
  starBalloonImage: "",
  hazardBalloonImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof BalloonPopSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_BALLOON_POP_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof BalloonPopSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_BALLOON_POP_SKIN[key];
}

export function resolveBalloonPopSkin(
  skin: Readonly<Record<string, string>> | undefined,
): BalloonPopSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    balloonImage: pickOptImg(s, "balloonImage"),
    starBalloonImage: pickOptImg(s, "starBalloonImage"),
    hazardBalloonImage: pickOptImg(s, "hazardBalloonImage"),
  };
}

export const balloonPopManifest: GameEngineManifest = {
  engineId: parseEngineId("balloon-pop"),
  name: "霓虹戳气球",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "霓虹嘉年华漂浮气球挑战，连击戳破星辉金气球，避开电流刺球",
  skinSlots: [
    {
      key: "themePrimary",
      label: "霓虹主色",
      type: "color",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "星辉高光色",
      type: "color",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.bgImage,
      required: false,
    },
    {
      key: "balloonImage",
      label: "霓虹气球图",
      type: "image",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.balloonImage,
      required: false,
    },
    {
      key: "starBalloonImage",
      label: "星辉金气球图",
      type: "image",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.starBalloonImage,
      required: false,
    },
    {
      key: "hazardBalloonImage",
      label: "电流刺球图",
      type: "image",
      defaultValue: DEFAULT_BALLOON_POP_SKIN.hazardBalloonImage,
      required: false,
    },
  ],
};
