import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tileTripleEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = tileTripleEngineParamsSchema;
export type TileTripleEngineParams = z.infer<typeof tileTripleEngineParamsSchema>;

export interface TileTripleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_TILE_TRIPLE_SKIN: TileTripleSkinConfig = {
  themePrimary: "#059669",
  accentColor: "#FDE047",
  themeBgTop: "#064E3B",
  themeBgBottom: "#041C16",
  bgImage: "/assets/nano-banana/tile-triple-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveTileTripleSkin(
  skin: Readonly<Record<string, string>>,
): TileTripleSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TILE_TRIPLE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TILE_TRIPLE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TILE_TRIPLE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TILE_TRIPLE_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_TILE_TRIPLE_SKIN.bgImage,
  };
}

export const tileTripleManifest: GameEngineManifest = {
  engineId: parseEngineId("tile-triple"),
  name: "国潮三消堆叠",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "三层立体国潮叠牌与七格手牌槽自动三连消除，满槽免费重置续战，满 60 分抽奖",
  display: { badgeLabel: "国潮三消" },
  skinSlots: [
    { key: "themePrimary", label: "翠玉牌桌绿", type: "color", required: true, defaultValue: "#059669" },
    { key: "accentColor", label: "锦绣流金色", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#041C16" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/tile-triple-stage-bg.jpg" },
  ],
};
