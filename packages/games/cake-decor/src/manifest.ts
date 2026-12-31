import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const cakeDecorEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = cakeDecorEngineParamsSchema;
export type CakeDecorEngineParams = z.infer<typeof cakeDecorEngineParamsSchema>;

export interface CakeDecorSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly cakeImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CAKE_DECOR_SKIN: CakeDecorSkinConfig = {
  themePrimary: "#F43F5E",
  accentColor: "#FEF08A",
  themeBgTop: "#881337",
  themeBgBottom: "#2D0A18",
  cakeImage: "/assets/nano-banana/prop-cream-cake.png",
  bgImage: "/assets/nano-banana/cake-decor-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCakeDecorSkin(
  skin: Readonly<Record<string, string>>,
): CakeDecorSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CAKE_DECOR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CAKE_DECOR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CAKE_DECOR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CAKE_DECOR_SKIN.themeBgBottom),
    cakeImage:
      skin["cakeImage"] !== undefined
        ? skin["cakeImage"].trim()
        : DEFAULT_CAKE_DECOR_SKIN.cakeImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_CAKE_DECOR_SKIN.bgImage,
  };
}

export const cakeDecorManifest: GameEngineManifest = {
  engineId: parseEngineId("cake-decor"),
  name: "烘焙裱花甜品师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "看准发光裱花槽精准点缀草莓马卡龙，满 50 分解锁抽奖",
  display: { badgeLabel: "烘焙裱花" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#F43F5E" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#881337" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2D0A18" },
    {
      key: "cakeImage",
      label: "蛋糕底图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-cream-cake.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/cake-decor-stage-bg.jpg",
    },
  ],
};
