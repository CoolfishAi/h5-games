import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const dartWheelEngineParamsSchema = z
  .object({
    throwDurationMs: z.number().int().min(700).max(2400).optional(),
  })
  .strict();

export const engineParamsSchema = dartWheelEngineParamsSchema;

export type DartWheelEngineParams = z.infer<typeof dartWheelEngineParamsSchema>;

export interface DartWheelSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly dartImage: string;
  readonly balloonAccent: string;
}

export const DEFAULT_DART_WHEEL_SKIN: DartWheelSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FACC15",
  themeBgTop: "#881337",
  themeBgBottom: "#1E1B4B",
  bgImage: "",
  centerButtonText: "掷出飞镖",
  dartImage: "",
  balloonAccent: "#F43F5E",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof DartWheelSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_DART_WHEEL_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof DartWheelSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_DART_WHEEL_SKIN[key];
}

export function resolveDartWheelSkin(
  skin: Readonly<Record<string, string>> | undefined,
): DartWheelSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    dartImage: pickOptImg(s, "dartImage"),
    balloonAccent: pickStr(s, "balloonAccent"),
  };
}

export const dartWheelManifest: GameEngineManifest = {
  engineId: parseEngineId("dart-wheel"),
  name: "飞镖扎气球",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "嘉年华 9 球霓虹气球墙，掷出旋转飞镖精准扎爆对应奖品气球",
  skinSlots: [
    {
      key: "themePrimary",
      label: "嘉年华主色",
      type: "color",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "霓虹金高光色",
      type: "color",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "投掷主按钮文案",
      type: "text",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "dartImage",
      label: "飞镖贴图",
      type: "image",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.dartImage,
      required: false,
    },
    {
      key: "balloonAccent",
      label: "气球主高光色",
      type: "color",
      defaultValue: DEFAULT_DART_WHEEL_SKIN.balloonAccent,
      required: false,
    },
  ],
};
