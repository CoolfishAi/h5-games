import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const skiSlalomEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = skiSlalomEngineParamsSchema;
export type SkiSlalomEngineParams = z.infer<typeof skiSlalomEngineParamsSchema>;

export interface SkiSlalomSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly skierImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SKI_SLALOM_SKIN: SkiSlalomSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#F97316",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#071626",
  skierImage: "/assets/nano-banana/sprite-ski-mascot.png",
  bgImage: "/assets/nano-banana/ski-slalom-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSkiSlalomSkin(skin: Readonly<Record<string, string>>): SkiSlalomSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SKI_SLALOM_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SKI_SLALOM_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SKI_SLALOM_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SKI_SLALOM_SKIN.themeBgBottom),
    skierImage: skin["skierImage"] !== undefined ? skin["skierImage"]!.trim() : DEFAULT_SKI_SLALOM_SKIN.skierImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SKI_SLALOM_SKIN.bgImage,
  };
}

export const skiSlalomManifest: GameEngineManifest = {
  engineId: parseEngineId("ski-slalom"),
  name: "极速滑雪回转",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "滑动雪板绕过松树穿越红蓝旗门，连击满 60 分解锁抽奖",
  display: { badgeLabel: "滑雪60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "强调橙", type: "color", required: true, defaultValue: "#F97316" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#071626" },
    { key: "skierImage", label: "滑雪角色图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-ski-mascot.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/ski-slalom-stage-bg.jpg" },
  ],
};
