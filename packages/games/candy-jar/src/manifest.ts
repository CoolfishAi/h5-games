import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const candyJarEngineParamsSchema = z
  .object({
    shakeDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export type CandyJarEngineParams = z.infer<typeof candyJarEngineParamsSchema>;

export interface CandyJarSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly jarImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CANDY_JAR_SKIN: CandyJarSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE047",
  themeBgTop: "#9D174D",
  themeBgBottom: "#3B0726",
  centerButtonText: "摇开糖果罐",
  jarImage: "/assets/nano-banana/prop-candy-jar.png",
  bgImage: "/assets/nano-banana/candy-jar-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveCandyJarSkin(skin: Readonly<Record<string, string>>): CandyJarSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CANDY_JAR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CANDY_JAR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CANDY_JAR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CANDY_JAR_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_CANDY_JAR_SKIN.centerButtonText),
    jarImage: skin["jarImage"] !== undefined ? skin["jarImage"]!.trim() : DEFAULT_CANDY_JAR_SKIN.jarImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_CANDY_JAR_SKIN.bgImage,
  };
}

export const candyJarManifest: GameEngineManifest = {
  engineId: parseEngineId("candy-jar"),
  name: "糖果盲罐抽礼",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "摇晃梦幻玻璃糖果罐，彩糖飞溅掉落专属甜蜜好礼",
  display: { badgeLabel: "甜蜜盲罐" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#9D174D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#3B0726" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "摇开糖果罐" },
    { key: "jarImage", label: "糖果罐图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-candy-jar.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/candy-jar-stage-bg.jpg" },
  ],
};

export const engineParamsSchema = candyJarEngineParamsSchema;
