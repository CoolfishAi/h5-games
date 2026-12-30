import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const skateboardJumpEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = skateboardJumpEngineParamsSchema;
export type SkateboardJumpEngineParams = z.infer<typeof skateboardJumpEngineParamsSchema>;

export interface SkateboardJumpSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly skaterImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SKATEBOARD_JUMP_SKIN: SkateboardJumpSkinConfig = {
  themePrimary: "#F97316",
  accentColor: "#FACC15",
  themeBgTop: "#4C1D95",
  themeBgBottom: "#0F172A",
  skaterImage: "/assets/nano-banana/sprite-skater-mascot.png",
  bgImage: "/assets/nano-banana/skateboard-jump-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSkateboardJumpSkin(skin: Readonly<Record<string, string>>): SkateboardJumpSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SKATEBOARD_JUMP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SKATEBOARD_JUMP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SKATEBOARD_JUMP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SKATEBOARD_JUMP_SKIN.themeBgBottom),
    skaterImage: skin["skaterImage"] !== undefined ? skin["skaterImage"]!.trim() : DEFAULT_SKATEBOARD_JUMP_SKIN.skaterImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SKATEBOARD_JUMP_SKIN.bgImage,
  };
}

export const skateboardJumpManifest: GameEngineManifest = {
  engineId: parseEngineId("skateboard-jump"),
  name: "街头滑板炫技",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "轻触起跳二段翻板越过路障，收集闪电罐满 60 分抽奖",
  display: { badgeLabel: "滑板跑酷" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#F97316" },
    { key: "accentColor", label: "强调黄", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#4C1D95" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "skaterImage", label: "滑板角色图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-skater-mascot.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/skateboard-jump-stage-bg.jpg" },
  ],
};
