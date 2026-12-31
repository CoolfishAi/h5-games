import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const mahjongPairEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = mahjongPairEngineParamsSchema;
export type MahjongPairEngineParams = z.infer<typeof mahjongPairEngineParamsSchema>;

export interface MahjongPairSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_MAHJONG_PAIR_SKIN: MahjongPairSkinConfig = {
  themePrimary: "#059669",
  accentColor: "#FDE047",
  themeBgTop: "#064E3B",
  themeBgBottom: "#051914",
  bgImage: "/assets/nano-banana/mahjong-pair-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveMahjongPairSkin(
  skin: Readonly<Record<string, string>>,
): MahjongPairSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MAHJONG_PAIR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MAHJONG_PAIR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MAHJONG_PAIR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MAHJONG_PAIR_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_MAHJONG_PAIR_SKIN.bgImage,
  };
}

export const mahjongPairManifest: GameEngineManifest = {
  engineId: parseEngineId("mahjong-pair"),
  name: "国潮麻将连消",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "立体双层国潮麻将牌局，配对消除未压盖同花色麻将清台，满 50 分抽奖",
  display: { badgeLabel: "国潮麻将" },
  skinSlots: [
    { key: "themePrimary", label: "翡翠国潮绿", type: "color", required: true, defaultValue: "#059669" },
    { key: "accentColor", label: "琉璃鎏金色", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#051914" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/mahjong-pair-stage-bg.jpg" },
  ],
};
