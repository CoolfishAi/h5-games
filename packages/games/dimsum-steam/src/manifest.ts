import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const dimsumSteamEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = dimsumSteamEngineParamsSchema;
export type DimsumSteamEngineParams = z.infer<typeof dimsumSteamEngineParamsSchema>;

export interface DimsumSteamSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_DIMSUM_STEAM_SKIN: DimsumSteamSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FEF08A",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#1F0E08",
  propImage: "/assets/nano-banana/prop-dimsum-basket.png",
  bgImage: "/assets/nano-banana/dimsum-steam-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveDimsumSteamSkin(
  skin: Readonly<Record<string, string>>,
): DimsumSteamSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_DIMSUM_STEAM_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_DIMSUM_STEAM_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_DIMSUM_STEAM_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_DIMSUM_STEAM_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_DIMSUM_STEAM_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_DIMSUM_STEAM_SKIN.bgImage,
  };
}

export const dimsumSteamManifest: GameEngineManifest = {
  engineId: parseEngineId("dimsum-steam"),
  name: "广式早茶蒸笼",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按茶楼客单拣选 3 件招牌广式点心入蒸笼，点击揭盖出笼叠连击满 60 分抽奖",
  display: { badgeLabel: "早茶蒸笼" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "蒸笼金", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1F0E08" },
    {
      key: "propImage",
      label: "蒸笼道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-dimsum-basket.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/dimsum-steam-stage-bg.jpg",
    },
  ],
};
