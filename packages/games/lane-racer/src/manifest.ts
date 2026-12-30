import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const laneRacerEngineParamsSchema = z
  .object({
    coinPoints: z.number().int().min(10).max(30).optional(),
    nitroPoints: z.number().int().min(20).max(50).optional(),
    crashPenalty: z.number().int().min(5).max(30).optional(),
    roadSpeed: z.number().int().min(260).max(620).optional(),
  })
  .strict();

export const engineParamsSchema = laneRacerEngineParamsSchema;

export type LaneRacerEngineParams = z.infer<typeof laneRacerEngineParamsSchema>;

export interface LaneRacerSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly carImage: string;
  readonly coinImage: string;
  readonly coneImage: string;
}

export const DEFAULT_LANE_RACER_SKIN: LaneRacerSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#FACC15",
  themeBgTop: "#0F172A",
  themeBgBottom: "#020617",
  bgImage: "",
  carImage: "",
  coinImage: "",
  coneImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof LaneRacerSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_LANE_RACER_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof LaneRacerSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_LANE_RACER_SKIN[key];
}

export function resolveLaneRacerSkin(
  skin: Readonly<Record<string, string>> | undefined,
): LaneRacerSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    carImage: pickOptImg(s, "carImage"),
    coinImage: pickOptImg(s, "coinImage"),
    coneImage: pickOptImg(s, "coneImage"),
  };
}

export const laneRacerManifest: GameEngineManifest = {
  engineId: parseEngineId("lane-racer"),
  name: "极速霓虹飙车",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "三车道午夜霓虹极速飙车，变道吃金币氮气并闪避路障冲刺高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "霓虹赛道主色",
      type: "color",
      defaultValue: DEFAULT_LANE_RACER_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "氮气金光色",
      type: "color",
      defaultValue: DEFAULT_LANE_RACER_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_LANE_RACER_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_LANE_RACER_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_LANE_RACER_SKIN.bgImage,
      required: false,
    },
    {
      key: "carImage",
      label: "赛车贴图",
      type: "image",
      defaultValue: DEFAULT_LANE_RACER_SKIN.carImage,
      required: false,
    },
    {
      key: "coinImage",
      label: "金币贴图",
      type: "image",
      defaultValue: DEFAULT_LANE_RACER_SKIN.coinImage,
      required: false,
    },
    {
      key: "coneImage",
      label: "路障锥贴图",
      type: "image",
      defaultValue: DEFAULT_LANE_RACER_SKIN.coneImage,
      required: false,
    },
  ],
};
