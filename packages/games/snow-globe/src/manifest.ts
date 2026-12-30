import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const engineParamsSchema = z
  .object({
    drawDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const snowGlobeEngineParamsSchema = engineParamsSchema;
export type SnowGlobeEngineParams = z.infer<typeof engineParamsSchema>;

export interface SnowGlobeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly globeImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SNOW_GLOBE_SKIN: SnowGlobeSkinConfig = {
  themePrimary: "#2563EB",
  accentColor: "#FEF08A",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#091332",
  centerButtonText: "摇动水晶雪球",
  globeImage: "/assets/nano-banana/prop-snow-globe.png",
  bgImage: "/assets/nano-banana/snow-globe-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveSnowGlobeSkin(
  skin: Readonly<Record<string, string>>,
): SnowGlobeSkinConfig {
  const rawGlobeImage = skin["globeImage"];
  const rawBgImage = skin["bgImage"];
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SNOW_GLOBE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SNOW_GLOBE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SNOW_GLOBE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SNOW_GLOBE_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_SNOW_GLOBE_SKIN.centerButtonText),
    globeImage:
      rawGlobeImage !== undefined ? rawGlobeImage.trim() : DEFAULT_SNOW_GLOBE_SKIN.globeImage,
    bgImage: rawBgImage !== undefined ? rawBgImage.trim() : DEFAULT_SNOW_GLOBE_SKIN.bgImage,
  };
}

export const snowGlobeManifest: GameEngineManifest = {
  engineId: parseEngineId("snow-globe"),
  name: "梦幻水晶雪球",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "轻摇童话水晶雪球，漫天金雪旋舞点亮城堡揭晓惊喜",
  display: { badgeLabel: "水晶雪球" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#2563EB" },
    { key: "accentColor", label: "星雪金", type: "color", required: true, defaultValue: "#FEF08A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#091332" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "摇动水晶雪球" },
    {
      key: "globeImage",
      label: "水晶雪球图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-snow-globe.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/snow-globe-stage-bg.jpg",
    },
  ],
};
