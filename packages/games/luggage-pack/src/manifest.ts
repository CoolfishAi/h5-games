import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const luggagePackEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = luggagePackEngineParamsSchema;
export type LuggagePackEngineParams = z.infer<typeof luggagePackEngineParamsSchema>;

export interface LuggagePackSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly suitcaseImage: string;
  readonly bgImage: string;
}

export const DEFAULT_LUGGAGE_PACK_SKIN: LuggagePackSkinConfig = {
  themePrimary: "#0284C7",
  accentColor: "#FACC15",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#07162A",
  suitcaseImage: "/assets/nano-banana/prop-travel-suitcase.png",
  bgImage: "/assets/nano-banana/luggage-pack-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveLuggagePackSkin(
  skin: Readonly<Record<string, string>>,
): LuggagePackSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_LUGGAGE_PACK_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_LUGGAGE_PACK_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_LUGGAGE_PACK_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_LUGGAGE_PACK_SKIN.themeBgBottom),
    suitcaseImage:
      skin["suitcaseImage"] !== undefined
        ? skin["suitcaseImage"].trim()
        : DEFAULT_LUGGAGE_PACK_SKIN.suitcaseImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_LUGGAGE_PACK_SKIN.bgImage,
  };
}

export const luggagePackManifest: GameEngineManifest = {
  engineId: parseEngineId("luggage-pack"),
  name: "极速行李箱打包",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "点击放置相机墨镜护照填满 4×4 行李箱，满 50 分抽奖",
  display: { badgeLabel: "旅行收纳" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0284C7" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#07162A" },
    {
      key: "suitcaseImage",
      label: "行李箱图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-travel-suitcase.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/luggage-pack-stage-bg.jpg",
    },
  ],
};
