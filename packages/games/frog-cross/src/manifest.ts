import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const frogCrossEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = frogCrossEngineParamsSchema;
export type FrogCrossEngineParams = z.infer<typeof frogCrossEngineParamsSchema>;

export interface FrogCrossSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly frogImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FROG_CROSS_SKIN: FrogCrossSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FDE047",
  themeBgTop: "#065F46",
  themeBgBottom: "#031D1A",
  frogImage: "/assets/nano-banana/sprite-lucky-frog.png",
  bgImage: "/assets/nano-banana/frog-cross-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveFrogCrossSkin(skin: Readonly<Record<string, string>>): FrogCrossSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FROG_CROSS_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FROG_CROSS_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FROG_CROSS_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FROG_CROSS_SKIN.themeBgBottom),
    frogImage: skin["frogImage"] !== undefined ? skin["frogImage"]!.trim() : DEFAULT_FROG_CROSS_SKIN.frogImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_FROG_CROSS_SKIN.bgImage,
  };
}

export const frogCrossManifest: GameEngineManifest = {
  engineId: parseEngineId("frog-cross"),
  name: "青蛙过河跳荷叶",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "轻触跃上漂流荷叶捕捉萤火虫登岸，满 60 分解锁抽奖",
  display: { badgeLabel: "跳荷叶60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "强调黄", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#065F46" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#031D1A" },
    { key: "frogImage", label: "青蛙角色图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-lucky-frog.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/frog-cross-stage-bg.jpg" },
  ],
};
