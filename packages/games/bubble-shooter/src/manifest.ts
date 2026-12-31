import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const bubbleShooterEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = bubbleShooterEngineParamsSchema;
export type BubbleShooterEngineParams = z.infer<typeof bubbleShooterEngineParamsSchema>;

export interface BubbleShooterSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_BUBBLE_SHOOTER_SKIN: BubbleShooterSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FDE047",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#082F49",
  bgImage: "/assets/nano-banana/bubble-shooter-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBubbleShooterSkin(skin: Readonly<Record<string, string>>): BubbleShooterSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BUBBLE_SHOOTER_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BUBBLE_SHOOTER_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BUBBLE_SHOOTER_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BUBBLE_SHOOTER_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_BUBBLE_SHOOTER_SKIN.bgImage,
  };
}

export const bubbleShooterManifest: GameEngineManifest = {
  engineId: parseEngineId("bubble-shooter"),
  name: "泡泡龙消消",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "瞄准发射同色泡泡，3连爆破触发连击满 60 分抽奖",
  display: { badgeLabel: "彩虹连消" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#082F49" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/bubble-shooter-stage-bg.jpg" },
  ],
};
