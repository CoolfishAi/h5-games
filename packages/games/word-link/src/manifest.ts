import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const wordLinkEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = wordLinkEngineParamsSchema;
export type WordLinkEngineParams = z.infer<typeof wordLinkEngineParamsSchema>;

export interface WordLinkSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_WORD_LINK_SKIN: WordLinkSkinConfig = {
  themePrimary: "#B45309",
  accentColor: "#FEF08A",
  themeBgTop: "#451A03",
  themeBgBottom: "#190B04",
  bgImage: "/assets/nano-banana/word-link-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveWordLinkSkin(skin: Readonly<Record<string, string>>): WordLinkSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_WORD_LINK_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_WORD_LINK_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_WORD_LINK_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_WORD_LINK_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_WORD_LINK_SKIN.bgImage,
  };
}

export const wordLinkManifest: GameEngineManifest = {
  engineId: parseEngineId("word-link"),
  name: "诗词飞花令接龙",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "从九宫竹简中按序点选经典吉祥诗句，满 50 分抽奖",
  display: { badgeLabel: "诗词飞花" },
  skinSlots: [
    { key: "themePrimary", label: "竹简琥珀色", type: "color", required: true, defaultValue: "#B45309" },
    { key: "accentColor", label: "宣纸金墨色", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#451A03" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#190B04" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/word-link-stage-bg.jpg" },
  ],
};
