import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const golfPuttEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = golfPuttEngineParamsSchema;
export type GolfPuttEngineParams = z.infer<typeof golfPuttEngineParamsSchema>;

export interface GolfPuttSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_GOLF_PUTT_SKIN: GolfPuttSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FACC15",
  themeBgTop: "#14532D",
  themeBgBottom: "#052E16",
  bgImage: "/assets/nano-banana/golf-putt-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fb: string,
): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveGolfPuttSkin(
  skin: Readonly<Record<string, string>> | undefined,
): GolfPuttSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pick(s, "themePrimary", DEFAULT_GOLF_PUTT_SKIN.themePrimary),
    accentColor: pick(s, "accentColor", DEFAULT_GOLF_PUTT_SKIN.accentColor),
    themeBgTop: pick(s, "themeBgTop", DEFAULT_GOLF_PUTT_SKIN.themeBgTop),
    themeBgBottom: pick(s, "themeBgBottom", DEFAULT_GOLF_PUTT_SKIN.themeBgBottom),
    bgImage:
      s["bgImage"] !== undefined
        ? s["bgImage"]!.trim()
        : DEFAULT_GOLF_PUTT_SKIN.bgImage,
  };
}

export const golfPuttManifest: GameEngineManifest = {
  engineId: parseEngineId("golf-putt"),
  name: "迷你高尔夫",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "点击或拖动控制推杆方向与力度，进洞得分满 50 分抽奖",
  display: { badgeLabel: "一杆进洞" },
  skinSlots: [
    {
      key: "themePrimary",
      label: "主色调",
      type: "color",
      required: true,
      defaultValue: "#16A34A",
    },
    {
      key: "accentColor",
      label: "强调金",
      type: "color",
      required: true,
      defaultValue: "#FACC15",
    },
    {
      key: "themeBgTop",
      label: "顶部背景色",
      type: "color",
      required: true,
      defaultValue: "#14532D",
    },
    {
      key: "themeBgBottom",
      label: "底部背景色",
      type: "color",
      required: true,
      defaultValue: "#052E16",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/golf-putt-stage-bg.jpg",
    },
  ],
};
