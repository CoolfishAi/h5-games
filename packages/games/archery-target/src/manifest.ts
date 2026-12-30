import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const archeryTargetEngineParamsSchema = z
  .object({
    bullseyePoints: z.number().int().min(15).max(50).optional(),
    innerPoints: z.number().int().min(10).max(30).optional(),
    outerPoints: z.number().int().min(5).max(20).optional(),
    targetSpeed: z.number().int().min(80).max(360).optional(),
  })
  .strict();

export const engineParamsSchema = archeryTargetEngineParamsSchema;

export type ArcheryTargetEngineParams = z.infer<
  typeof archeryTargetEngineParamsSchema
>;

export interface ArcheryTargetSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly arrowImage: string;
  readonly targetRingColor: string;
}

export const DEFAULT_ARCHERY_TARGET_SKIN: ArcheryTargetSkinConfig = {
  themePrimary: "#15803D",
  accentColor: "#FACC15",
  themeBgTop: "#38BDF8",
  themeBgBottom: "#14532D",
  bgImage: "",
  arrowImage: "",
  targetRingColor: "#DC2626",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof ArcheryTargetSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_ARCHERY_TARGET_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof ArcheryTargetSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_ARCHERY_TARGET_SKIN[key];
}

export function resolveArcheryTargetSkin(
  skin: Readonly<Record<string, string>> | undefined,
): ArcheryTargetSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    arrowImage: pickOptImg(s, "arrowImage"),
    targetRingColor: pickStr(s, "targetRingColor"),
  };
}

export const archeryTargetManifest: GameEngineManifest = {
  engineId: parseEngineId("archery-target"),
  name: "神箭手射靶",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 森林游侠射箭挑战，瞄准移动靶心一箭十环赢好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "林间主色",
      type: "color",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "十环鎏金色",
      type: "color",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.bgImage,
      required: false,
    },
    {
      key: "arrowImage",
      label: "羽箭贴图",
      type: "image",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.arrowImage,
      required: false,
    },
    {
      key: "targetRingColor",
      label: "靶环红色",
      type: "color",
      defaultValue: DEFAULT_ARCHERY_TARGET_SKIN.targetRingColor,
      required: false,
    },
  ],
};
