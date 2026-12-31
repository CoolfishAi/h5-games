import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const kayakRapidsEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = kayakRapidsEngineParamsSchema;
export type KayakRapidsEngineParams = z.infer<typeof kayakRapidsEngineParamsSchema>;

export interface KayakRapidsSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_KAYAK_RAPIDS_SKIN: KayakRapidsSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#FBBF24",
  themeBgTop: "#0E4F6B",
  themeBgBottom: "#062133",
  propImage: "/assets/nano-banana/prop-kayak-paddle.png",
  bgImage: "/assets/nano-banana/kayak-rapids-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveKayakRapidsSkin(
  skin: Readonly<Record<string, string>>,
): KayakRapidsSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_KAYAK_RAPIDS_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_KAYAK_RAPIDS_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_KAYAK_RAPIDS_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_KAYAK_RAPIDS_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_KAYAK_RAPIDS_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_KAYAK_RAPIDS_SKIN.bgImage,
  };
}

export const kayakRapidsManifest: GameEngineManifest = {
  engineId: parseEngineId("kayak-rapids"),
  name: "激流皮划艇",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "三道峡谷激流闪避礁石与漩涡，穿越发光旗门与金浮标满 55 分抽奖",
  display: { badgeLabel: "激流60fps" },
  skinSlots: [
    { key: "themePrimary", label: "急流碧蓝", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "旗门鎏金", type: "color", required: true, defaultValue: "#FBBF24" },
    { key: "themeBgTop", label: "顶部峡谷水色", type: "color", required: true, defaultValue: "#0E4F6B" },
    { key: "themeBgBottom", label: "底部深潭色", type: "color", required: true, defaultValue: "#062133" },
    {
      key: "propImage",
      label: "皮划艇船桨图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-kayak-paddle.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/kayak-rapids-stage-bg.jpg",
    },
  ],
};
