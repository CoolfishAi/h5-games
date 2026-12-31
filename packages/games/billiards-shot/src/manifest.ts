import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const billiardsShotEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = billiardsShotEngineParamsSchema;
export type BilliardsShotEngineParams = z.infer<typeof billiardsShotEngineParamsSchema>;

export interface BilliardsShotSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly ballImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BILLIARDS_SHOT_SKIN: BilliardsShotSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#22D3EE",
  themeBgTop: "#064E3B",
  themeBgBottom: "#07151C",
  ballImage: "/assets/nano-banana/prop-billiards-ball.png",
  bgImage: "/assets/nano-banana/billiards-shot-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBilliardsShotSkin(skin: Readonly<Record<string, string>>): BilliardsShotSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BILLIARDS_SHOT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BILLIARDS_SHOT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BILLIARDS_SHOT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BILLIARDS_SHOT_SKIN.themeBgBottom),
    ballImage: skin["ballImage"] !== undefined ? skin["ballImage"]!.trim() : DEFAULT_BILLIARDS_SHOT_SKIN.ballImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_BILLIARDS_SHOT_SKIN.bgImage,
  };
}

export const billiardsShotManifest: GameEngineManifest = {
  engineId: parseEngineId("billiards-shot"),
  name: "霓虹桌球一杆清",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "拖拽瞄准击打母球，反弹进袋连击满 60 分解锁抽奖",
  display: { badgeLabel: "桌球60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "强调青", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#07151C" },
    { key: "ballImage", label: "黄金母球图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-billiards-ball.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/billiards-shot-stage-bg.jpg" },
  ],
};
