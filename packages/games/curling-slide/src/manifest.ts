import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const curlingSlideEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = curlingSlideEngineParamsSchema;
export type CurlingSlideEngineParams = z.infer<typeof curlingSlideEngineParamsSchema>;

export interface CurlingSlideSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly stoneImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CURLING_SLIDE_SKIN: CurlingSlideSkinConfig = {
  themePrimary: "#0284C7",
  accentColor: "#F43F5E",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#071726",
  stoneImage: "/assets/nano-banana/prop-curling-stone.png",
  bgImage: "/assets/nano-banana/curling-slide-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveCurlingSlideSkin(
  skin: Readonly<Record<string, string>>,
): CurlingSlideSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CURLING_SLIDE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CURLING_SLIDE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CURLING_SLIDE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CURLING_SLIDE_SKIN.themeBgBottom),
    stoneImage:
      skin["stoneImage"] !== undefined
        ? skin["stoneImage"].trim()
        : DEFAULT_CURLING_SLIDE_SKIN.stoneImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_CURLING_SLIDE_SKIN.bgImage,
  };
}

export const curlingSlideManifest: GameEngineManifest = {
  engineId: parseEngineId("curling-slide"),
  name: "冰壶精准推",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "蓄力推滑花岗岩冰壶并点击刷冰降摩擦，停入营垒靶环满 60 分抽奖",
  display: { badgeLabel: "冰壶60fps" },
  skinSlots: [
    { key: "themePrimary", label: "冰蓝主色", type: "color", required: true, defaultValue: "#0284C7" },
    { key: "accentColor", label: "营垒红心", type: "color", required: true, defaultValue: "#F43F5E" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#071726" },
    {
      key: "stoneImage",
      label: "冰壶图标",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-curling-stone.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/curling-slide-stage-bg.jpg",
    },
  ],
};
