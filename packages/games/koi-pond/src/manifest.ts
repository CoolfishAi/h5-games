import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const koiPondEngineParamsSchema = z
  .object({
    swimDurationMs: z.number().int().min(900).max(3200).optional(),
  })
  .strict();

export type KoiPondEngineParams = z.infer<typeof koiPondEngineParamsSchema>;

export interface KoiPondSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly waterColor: string;
  readonly centerButtonText: string;
  readonly koiImage: string;
  readonly bgImage: string;
}

export const DEFAULT_KOI_POND_SKIN: KoiPondSkinConfig = {
  themePrimary: "#0D9488",
  accentColor: "#FACC15",
  themeBgTop: "#0F4C5C",
  themeBgBottom: "#062A33",
  waterColor: "#0E7490",
  centerButtonText: "投币唤锦鲤",
  koiImage: "/assets/nano-banana/sprite-golden-koi.png",
  bgImage: "/assets/nano-banana/koi-pond-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveKoiPondSkin(skin: Readonly<Record<string, string>>): KoiPondSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_KOI_POND_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_KOI_POND_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_KOI_POND_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_KOI_POND_SKIN.themeBgBottom),
    waterColor: pick(skin, "waterColor", DEFAULT_KOI_POND_SKIN.waterColor),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_KOI_POND_SKIN.centerButtonText),
    koiImage: skin["koiImage"] !== undefined ? skin["koiImage"]!.trim() : DEFAULT_KOI_POND_SKIN.koiImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_KOI_POND_SKIN.bgImage,
  };
}

export const koiPondManifest: GameEngineManifest = {
  engineId: parseEngineId("koi-pond"),
  name: "锦鲤祈福池",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "投币唤起碧波涟漪，金色锦鲤跃向好运大奖",
  display: { badgeLabel: "国风锦鲤" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0D9488" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0F4C5C" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#062A33" },
    { key: "waterColor", label: "池水色", type: "color", required: false, defaultValue: "#0E7490" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "投币唤锦鲤" },
    { key: "koiImage", label: "锦鲤图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-golden-koi.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/koi-pond-stage-bg.jpg" },
  ],
};

export const engineParamsSchema = koiPondEngineParamsSchema;
