import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const flowerBouquetEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = flowerBouquetEngineParamsSchema;
export type FlowerBouquetEngineParams = z.infer<typeof flowerBouquetEngineParamsSchema>;

export interface FlowerBouquetSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FLOWER_BOUQUET_SKIN: FlowerBouquetSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE68A",
  themeBgTop: "#831843",
  themeBgBottom: "#1F0A1B",
  propImage: "/assets/nano-banana/prop-flower-bouquet.png",
  bgImage: "/assets/nano-banana/flower-bouquet-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveFlowerBouquetSkin(
  skin: Readonly<Record<string, string>>,
): FlowerBouquetSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FLOWER_BOUQUET_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FLOWER_BOUQUET_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FLOWER_BOUQUET_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FLOWER_BOUQUET_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_FLOWER_BOUQUET_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_FLOWER_BOUQUET_SKIN.bgImage,
  };
}

export const flowerBouquetManifest: GameEngineManifest = {
  engineId: parseEngineId("flower-bouquet"),
  name: "春日花艺师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按花束配方采选 3–4 枝鲜花并系丝带打包，连击满 60 分解锁抽奖",
  display: { badgeLabel: "春日花艺" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#831843" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1F0A1B" },
    {
      key: "propImage",
      label: "花束道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-flower-bouquet.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/flower-bouquet-stage-bg.jpg",
    },
  ],
};
