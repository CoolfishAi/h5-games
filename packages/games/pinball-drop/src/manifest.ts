import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const pinballDropEngineParamsSchema = z
  .object({
    dropDurationMs: z.number().int().min(1200).max(4500).optional(),
    pegRows: z.number().int().min(5).max(8).optional(),
  })
  .strict();

export const engineParamsSchema = pinballDropEngineParamsSchema;

export type PinballDropEngineParams = z.infer<
  typeof pinballDropEngineParamsSchema
>;

export interface PinballDropSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly ballImage: string;
  readonly pegColor: string;
}

export const DEFAULT_PINBALL_DROP_SKIN: PinballDropSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F0728",
  bgImage: "",
  centerButtonText: "发射幸运弹珠",
  ballImage: "",
  pegColor: "#FDE047",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof PinballDropSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_PINBALL_DROP_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof PinballDropSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_PINBALL_DROP_SKIN[key];
}

export function resolvePinballDropSkin(
  skin: Readonly<Record<string, string>> | undefined,
): PinballDropSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    ballImage: pickOptImg(s, "ballImage"),
    pegColor: pickStr(s, "pegColor"),
  };
}

export const pinballDropManifest: GameEngineManifest = {
  engineId: parseEngineId("pinball-drop"),
  name: "幸运弹珠台",
  version: "1.0.0",
  mode: "lottery",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典电玩 Plinko 幸运弹珠台，发射金球穿越霓虹钉阵精准落入奖品槽",
  skinSlots: [
    {
      key: "themePrimary",
      label: "弹珠机主色",
      type: "color",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "霓虹金高光色",
      type: "color",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "主发射按钮文案",
      type: "text",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "ballImage",
      label: "弹珠球体图",
      type: "image",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.ballImage,
      required: false,
    },
    {
      key: "pegColor",
      label: "钉柱荧光色",
      type: "color",
      defaultValue: DEFAULT_PINBALL_DROP_SKIN.pegColor,
      required: false,
    },
  ],
};
