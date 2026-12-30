import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const teaPourEngineParamsSchema = z
  .object({
    shakeDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = teaPourEngineParamsSchema;

export type TeaPourEngineParams = z.infer<typeof teaPourEngineParamsSchema>;

export interface TeaPourSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly cupImage: string;
  readonly bgImage: string;
}

export const DEFAULT_TEA_POUR_SKIN: TeaPourSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FDE68A",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#2A0F05",
  centerButtonText: "摇茶抽免单",
  cupImage: "/assets/nano-banana/prop-boba-cup.png",
  bgImage: "/assets/nano-banana/tea-pour-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveTeaPourSkin(skin: Readonly<Record<string, string>>): TeaPourSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TEA_POUR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TEA_POUR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TEA_POUR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TEA_POUR_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_TEA_POUR_SKIN.centerButtonText),
    cupImage: skin["cupImage"] !== undefined && "image" === "image" ? skin["cupImage"]!.trim() : pick(skin, "cupImage", DEFAULT_TEA_POUR_SKIN.cupImage),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_TEA_POUR_SKIN.bgImage,
  };
}

export const teaPourManifest: GameEngineManifest = {
  engineId: parseEngineId("tea-pour"),
  name: "摇茶兑盲杯",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "摇杯倾倒醇香珍珠奶茶，满杯芝士奶盖揭晓免单惊喜",
  display: { badgeLabel: "潮饮盲杯" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EA580C" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2A0F05" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "摇茶抽免单" },
    { key: "cupImage", label: "盲杯图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-boba-cup.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/tea-pour-stage-bg.jpg" },
  ],
};
