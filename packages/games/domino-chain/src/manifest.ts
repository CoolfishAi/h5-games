import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const dominoChainEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = dominoChainEngineParamsSchema;
export type DominoChainEngineParams = z.infer<typeof dominoChainEngineParamsSchema>;

export interface DominoChainSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_DOMINO_CHAIN_SKIN: DominoChainSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FACC15",
  themeBgTop: "#31102F",
  themeBgBottom: "#0E0714",
  propImage: "/assets/nano-banana/prop-domino-tile.png",
  bgImage: "/assets/nano-banana/domino-chain-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveDominoChainSkin(
  skin: Readonly<Record<string, string>>,
): DominoChainSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_DOMINO_CHAIN_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_DOMINO_CHAIN_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_DOMINO_CHAIN_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_DOMINO_CHAIN_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_DOMINO_CHAIN_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_DOMINO_CHAIN_SKIN.bgImage,
  };
}

export const dominoChainManifest: GameEngineManifest = {
  engineId: parseEngineId("domino-chain"),
  name: "多米诺推倒王",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "瞄准发射撞击球触发多米诺物理连锁推倒，撞落金奖砖满 60 分解锁抽奖",
  display: { badgeLabel: "多米诺物理" },
  skinSlots: [
    { key: "themePrimary", label: "炽红主色", type: "color", required: true, defaultValue: "#E11D48" },
    { key: "accentColor", label: "金砖高亮", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部剧场色", type: "color", required: true, defaultValue: "#31102F" },
    { key: "themeBgBottom", label: "底部深紫色", type: "color", required: true, defaultValue: "#0E0714" },
    {
      key: "propImage",
      label: "多米诺骨牌图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-domino-tile.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/domino-chain-stage-bg.jpg",
    },
  ],
};
