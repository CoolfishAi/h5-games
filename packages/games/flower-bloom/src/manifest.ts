import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const flowerBloomEngineParamsSchema = z
  .object({
    bloomDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = flowerBloomEngineParamsSchema;

export type FlowerBloomEngineParams = z.infer<typeof flowerBloomEngineParamsSchema>;

export interface FlowerBloomSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly flowerImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FLOWER_BLOOM_SKIN: FlowerBloomSkinConfig = {
  themePrimary: "#0D9488",
  accentColor: "#FDE047",
  themeBgTop: "#065F46",
  themeBgBottom: "#052E16",
  centerButtonText: "浇水绽好运",
  flowerImage: "/assets/nano-banana/prop-bloom-flower.png",
  bgImage: "/assets/nano-banana/flower-bloom-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveFlowerBloomSkin(skin: Readonly<Record<string, string>>): FlowerBloomSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FLOWER_BLOOM_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FLOWER_BLOOM_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FLOWER_BLOOM_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FLOWER_BLOOM_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_FLOWER_BLOOM_SKIN.centerButtonText),
    flowerImage: skin["flowerImage"] !== undefined && "image" === "image" ? skin["flowerImage"]!.trim() : pick(skin, "flowerImage", DEFAULT_FLOWER_BLOOM_SKIN.flowerImage),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_FLOWER_BLOOM_SKIN.bgImage,
  };
}

export const flowerBloomManifest: GameEngineManifest = {
  engineId: parseEngineId("flower-bloom"),
  name: "浇水开好运花",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "倾斜金水壶浇灌发光花苞，花瓣层层绽放露出专属礼遇",
  display: { badgeLabel: "治愈花房" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0D9488" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#065F46" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#052E16" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "浇水绽好运" },
    { key: "flowerImage", label: "花苞图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-bloom-flower.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/flower-bloom-stage-bg.jpg" },
  ],
};
