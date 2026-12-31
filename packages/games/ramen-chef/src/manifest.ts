import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const ramenChefEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = ramenChefEngineParamsSchema;
export type RamenChefEngineParams = z.infer<typeof ramenChefEngineParamsSchema>;

export interface RamenChefSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_RAMEN_CHEF_SKIN: RamenChefSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1F0908",
  propImage: "/assets/nano-banana/prop-ramen-bowl.png",
  bgImage: "/assets/nano-banana/ramen-chef-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveRamenChefSkin(
  skin: Readonly<Record<string, string>>,
): RamenChefSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_RAMEN_CHEF_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_RAMEN_CHEF_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_RAMEN_CHEF_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_RAMEN_CHEF_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_RAMEN_CHEF_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_RAMEN_CHEF_SKIN.bgImage,
  };
}

export const ramenChefManifest: GameEngineManifest = {
  engineId: parseEngineId("ramen-chef"),
  name: "深夜拉面馆",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按客单浇汤配菜组装拉面并点击上餐，热卖加急单连击满 60 分抽奖",
  display: { badgeLabel: "深夜拉面" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1F0908" },
    {
      key: "propImage",
      label: "拉面碗道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-ramen-bowl.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/ramen-chef-stage-bg.jpg",
    },
  ],
};
