import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const flappyBirdEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = flappyBirdEngineParamsSchema;
export type FlappyBirdEngineParams = z.infer<typeof flappyBirdEngineParamsSchema>;

export interface FlappyBirdSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly mascotImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FLAPPY_BIRD_SKIN: FlappyBirdSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FACC15",
  themeBgTop: "#0284C7",
  themeBgBottom: "#065F46",
  mascotImage: "/assets/nano-banana/sprite-flappy-mascot.png",
  bgImage: "/assets/nano-banana/flappy-bird-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveFlappyBirdSkin(skin: Readonly<Record<string, string>>): FlappyBirdSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FLAPPY_BIRD_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FLAPPY_BIRD_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FLAPPY_BIRD_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FLAPPY_BIRD_SKIN.themeBgBottom),
    mascotImage: skin["mascotImage"] !== undefined ? skin["mascotImage"]!.trim() : DEFAULT_FLAPPY_BIRD_SKIN.mascotImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_FLAPPY_BIRD_SKIN.bgImage,
  };
}

export const flappyBirdManifest: GameEngineManifest = {
  engineId: parseEngineId("flappy-bird"),
  name: "飞跃管道",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "点击屏幕或空格振翅穿越金门管道，满 45 分解锁抽奖",
  display: { badgeLabel: "晴空冲刺" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0284C7" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#065F46" },
    { key: "mascotImage", label: "飞鸟图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-flappy-mascot.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/flappy-bird-stage-bg.jpg" },
  ],
};
