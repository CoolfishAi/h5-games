import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const lanternRiddleEngineParamsSchema = z
  .object({
    revealDurationMs: z.number().int().min(700).max(2400).optional(),
  })
  .strict();

export const engineParamsSchema = lanternRiddleEngineParamsSchema;

export type LanternRiddleEngineParams = z.infer<
  typeof lanternRiddleEngineParamsSchema
>;

export interface LanternRiddleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly lanternImage: string;
  readonly glowColor: string;
}

export const DEFAULT_LANTERN_RIDDLE_SKIN: LanternRiddleSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0A0A",
  bgImage: "",
  centerButtonText: "点灯揭晓好礼",
  lanternImage: "",
  glowColor: "#FDE047",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof LanternRiddleSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_LANTERN_RIDDLE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof LanternRiddleSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_LANTERN_RIDDLE_SKIN[key];
}

export function resolveLanternRiddleSkin(
  skin: Readonly<Record<string, string>> | undefined,
): LanternRiddleSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    lanternImage: pickOptImg(s, "lanternImage"),
    glowColor: pickStr(s, "glowColor"),
  };
}

export const lanternRiddleManifest: GameEngineManifest = {
  engineId: parseEngineId("lantern-riddle"),
  name: "元宵猜灯谜",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "摇曳宫灯猜趣味灯谜，点击谜底签牌点亮金光揭晓惊喜好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "宫灯主色",
      type: "color",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "鎏金点缀色",
      type: "color",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "主按钮文案",
      type: "text",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "lanternImage",
      label: "宫灯主图",
      type: "image",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.lanternImage,
      required: false,
    },
    {
      key: "glowColor",
      label: "点亮金光色",
      type: "color",
      defaultValue: DEFAULT_LANTERN_RIDDLE_SKIN.glowColor,
      required: false,
    },
  ],
};
