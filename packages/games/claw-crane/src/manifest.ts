import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const clawCraneEngineParamsSchema = z
  .object({
    bearPoints: z.number().int().min(5).max(50).optional(),
    koiPoints: z.number().int().min(10).max(80).optional(),
    starPoints: z.number().int().min(5).max(40).optional(),
    trolleySpeed: z.number().int().min(120).max(480).optional(),
  })
  .strict();

export const engineParamsSchema = clawCraneEngineParamsSchema;

export type ClawCraneEngineParams = z.infer<typeof clawCraneEngineParamsSchema>;

export interface ClawCraneSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly plushBearImage: string;
  readonly plushKoiImage: string;
  readonly plushStarImage: string;
  readonly clawImage: string;
}

export const DEFAULT_CLAW_CRANE_SKIN: ClawCraneSkinConfig = {
  themePrimary: "#2563EB",
  accentColor: "#FACC15",
  themeBgTop: "#60A5FA",
  themeBgBottom: "#1E3A8A",
  bgImage: "",
  plushBearImage: "",
  plushKoiImage: "",
  plushStarImage: "",
  clawImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof ClawCraneSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_CLAW_CRANE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof ClawCraneSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_CLAW_CRANE_SKIN[key];
}

export function resolveClawCraneSkin(
  skin: Readonly<Record<string, string>> | undefined,
): ClawCraneSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    plushBearImage: pickOptImg(s, "plushBearImage"),
    plushKoiImage: pickOptImg(s, "plushKoiImage"),
    plushStarImage: pickOptImg(s, "plushStarImage"),
    clawImage: pickOptImg(s, "clawImage"),
  };
}

export const clawCraneManifest: GameEngineManifest = {
  engineId: parseEngineId("claw-crane"),
  name: "欢乐娃娃机",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 街机抓娃娃机，看准时机一键下爪抓满高分玩偶",
  skinSlots: [
    {
      key: "themePrimary",
      label: "街机主色",
      type: "color",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "霓虹高光色",
      type: "color",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "机柜舞台背景图",
      type: "image",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.bgImage,
      required: false,
    },
    {
      key: "plushBearImage",
      label: "泰迪熊玩偶图",
      type: "image",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.plushBearImage,
      required: false,
    },
    {
      key: "plushKoiImage",
      label: "锦鲤玩偶图",
      type: "image",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.plushKoiImage,
      required: false,
    },
    {
      key: "plushStarImage",
      label: "星星抱枕图",
      type: "image",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.plushStarImage,
      required: false,
    },
    {
      key: "clawImage",
      label: "自定义爪头图",
      type: "image",
      defaultValue: DEFAULT_CLAW_CRANE_SKIN.clawImage,
      required: false,
    },
  ],
};
