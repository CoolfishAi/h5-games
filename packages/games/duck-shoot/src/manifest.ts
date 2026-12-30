import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const duckShootEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = duckShootEngineParamsSchema;
export type DuckShootEngineParams = z.infer<typeof duckShootEngineParamsSchema>;

export interface DuckShootSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly duckImage: string;
  readonly bgImage: string;
}

export const DEFAULT_DUCK_SHOOT_SKIN: DuckShootSkinConfig = {
  themePrimary: "#EAB308",
  accentColor: "#FB7185",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#0F172A",
  duckImage: "/assets/nano-banana/sprite-rubber-duck.png",
  bgImage: "/assets/nano-banana/duck-shoot-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveDuckShootSkin(skin: Readonly<Record<string, string>>): DuckShootSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_DUCK_SHOOT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_DUCK_SHOOT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_DUCK_SHOOT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_DUCK_SHOOT_SKIN.themeBgBottom),
    duckImage: skin["duckImage"] !== undefined ? skin["duckImage"]!.trim() : DEFAULT_DUCK_SHOOT_SKIN.duckImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_DUCK_SHOOT_SKIN.bgImage,
  };
}

export const duckShootManifest: GameEngineManifest = {
  engineId: parseEngineId("duck-shoot"),
  name: "夜市打鸭子",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "轻触移动黄鸭靶心连击得分，满 60 分赢夜市好礼",
  display: { badgeLabel: "夜市神枪" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EAB308" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FB7185" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "duckImage", label: "黄鸭图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-rubber-duck.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/duck-shoot-stage-bg.jpg" },
  ],
};
