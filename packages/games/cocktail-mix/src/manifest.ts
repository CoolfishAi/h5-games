import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const cocktailMixEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = cocktailMixEngineParamsSchema;
export type CocktailMixEngineParams = z.infer<typeof cocktailMixEngineParamsSchema>;

export interface CocktailMixSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_COCKTAIL_MIX_SKIN: CocktailMixSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#F472B6",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#09071A",
  propImage: "/assets/nano-banana/prop-cocktail-shaker.png",
  bgImage: "/assets/nano-banana/cocktail-mix-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCocktailMixSkin(
  skin: Readonly<Record<string, string>>,
): CocktailMixSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_COCKTAIL_MIX_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_COCKTAIL_MIX_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_COCKTAIL_MIX_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_COCKTAIL_MIX_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_COCKTAIL_MIX_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_COCKTAIL_MIX_SKIN.bgImage,
  };
}

export const cocktailMixManifest: GameEngineManifest = {
  engineId: parseEngineId("cocktail-mix"),
  name: "星夜调酒师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按星夜配方依次倒入 3 层缤纷特调液，连点雪克杯 2 次摇匀出杯满 60 分抽奖",
  display: { badgeLabel: "星夜调酒" },
  skinSlots: [
    { key: "themePrimary", label: "蓝柑主色", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "霓虹粉", type: "color", required: true, defaultValue: "#F472B6" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#09071A" },
    {
      key: "propImage",
      label: "雪克杯道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-cocktail-shaker.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/cocktail-mix-stage-bg.jpg",
    },
  ],
};
