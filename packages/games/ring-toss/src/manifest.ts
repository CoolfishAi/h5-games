import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const ringTossEngineParamsSchema = z
  .object({
    tossDurationMs: z.number().int().min(700).max(3000).optional(),
  })
  .strict();

export const engineParamsSchema = ringTossEngineParamsSchema;

export type RingTossEngineParams = z.infer<typeof ringTossEngineParamsSchema>;

export interface RingTossSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly ringImage: string;
  readonly boothAccent: string;
}

export const DEFAULT_RING_TOSS_SKIN: RingTossSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0A0A",
  bgImage: "",
  centerButtonText: "抛环套好礼",
  ringImage: "",
  boothAccent: "#F59E0B",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof RingTossSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_RING_TOSS_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof RingTossSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_RING_TOSS_SKIN[key];
}

export function resolveRingTossSkin(
  skin: Readonly<Record<string, string>> | undefined,
): RingTossSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    ringImage: pickOptImg(s, "ringImage"),
    boothAccent: pickStr(s, "boothAccent"),
  };
}

export const ringTossManifest: GameEngineManifest = {
  engineId: parseEngineId("ring-toss"),
  name: "庙会套圈圈",
  version: "1.0.0",
  mode: "lottery",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典游园庙会套圈圈，抛环划弧套中陈列台上的心仪好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "庙会主色",
      type: "color",
      defaultValue: DEFAULT_RING_TOSS_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "鎏金高光色",
      type: "color",
      defaultValue: DEFAULT_RING_TOSS_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_RING_TOSS_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_RING_TOSS_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_RING_TOSS_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "抛环主按钮文案",
      type: "text",
      defaultValue: DEFAULT_RING_TOSS_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "ringImage",
      label: "套圈圆环图",
      type: "image",
      defaultValue: DEFAULT_RING_TOSS_SKIN.ringImage,
      required: false,
    },
    {
      key: "boothAccent",
      label: "展台描边色",
      type: "color",
      defaultValue: DEFAULT_RING_TOSS_SKIN.boothAccent,
      required: false,
    },
  ],
};
