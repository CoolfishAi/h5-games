import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const coinPusherEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = coinPusherEngineParamsSchema;
export type CoinPusherEngineParams = z.infer<typeof coinPusherEngineParamsSchema>;

export interface CoinPusherSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly coinImage: string;
  readonly bgImage: string;
}

export const DEFAULT_COIN_PUSHER_SKIN: CoinPusherSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#07091A",
  coinImage: "/assets/nano-banana/prop-gold-coin.png",
  bgImage: "/assets/nano-banana/coin-pusher-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveCoinPusherSkin(
  skin: Readonly<Record<string, string>>,
): CoinPusherSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_COIN_PUSHER_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_COIN_PUSHER_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_COIN_PUSHER_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_COIN_PUSHER_SKIN.themeBgBottom),
    coinImage:
      skin["coinImage"] !== undefined
        ? skin["coinImage"].trim()
        : DEFAULT_COIN_PUSHER_SKIN.coinImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_COIN_PUSHER_SKIN.bgImage,
  };
}

export const coinPusherManifest: GameEngineManifest = {
  engineId: parseEngineId("coin-pusher"),
  name: "霓虹推币机",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "点击顶部槽位投币，往复推板推落金币与彩盒满 60 分解锁抽奖",
  display: { badgeLabel: "推币物理" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "高亮金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#07091A" },
    {
      key: "coinImage",
      label: "金币图标",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-gold-coin.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/coin-pusher-stage-bg.jpg",
    },
  ],
};
