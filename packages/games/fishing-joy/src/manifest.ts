import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const fishingJoyEngineParamsSchema = z
  .object({
    fishPoints: z.number().int().min(5).max(25).optional(),
    koiPoints: z.number().int().min(20).max(50).optional(),
    pufferPenalty: z.number().int().min(5).max(30).optional(),
  })
  .strict();

export const engineParamsSchema = fishingJoyEngineParamsSchema;

export type FishingJoyEngineParams = z.infer<
  typeof fishingJoyEngineParamsSchema
>;

export interface FishingJoySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly fishImage: string;
  readonly koiImage: string;
  readonly pufferImage: string;
  readonly netColor: string;
}

export const DEFAULT_FISHING_JOY_SKIN: FishingJoySkinConfig = {
  themePrimary: "#0284C7",
  accentColor: "#FDE047",
  themeBgTop: "#0369A1",
  themeBgBottom: "#082F49",
  bgImage: "",
  fishImage: "",
  koiImage: "",
  pufferImage: "",
  netColor: "#38BDF8",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof FishingJoySkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_FISHING_JOY_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof FishingJoySkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_FISHING_JOY_SKIN[key];
}

export function resolveFishingJoySkin(
  skin: Readonly<Record<string, string>> | undefined,
): FishingJoySkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    fishImage: pickOptImg(s, "fishImage"),
    koiImage: pickOptImg(s, "koiImage"),
    pufferImage: pickOptImg(s, "pufferImage"),
    netColor: pickStr(s, "netColor"),
  };
}

export const fishingJoyManifest: GameEngineManifest = {
  engineId: parseEngineId("fishing-joy"),
  name: "深海捕鱼达人",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "珊瑚海洋馆发射泡泡渔网，一网多捕小丑鱼与金锦鲤，躲避刺豚赢高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "深海主色",
      type: "color",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "锦鲤金高光色",
      type: "color",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.bgImage,
      required: false,
    },
    {
      key: "fishImage",
      label: "小丑鱼贴图",
      type: "image",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.fishImage,
      required: false,
    },
    {
      key: "koiImage",
      label: "金锦鲤贴图",
      type: "image",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.koiImage,
      required: false,
    },
    {
      key: "pufferImage",
      label: "刺豚贴图",
      type: "image",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.pufferImage,
      required: false,
    },
    {
      key: "netColor",
      label: "泡泡渔网色",
      type: "color",
      defaultValue: DEFAULT_FISHING_JOY_SKIN.netColor,
      required: false,
    },
  ],
};
