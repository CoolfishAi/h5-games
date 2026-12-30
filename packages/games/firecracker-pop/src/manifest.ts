import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const firecrackerPopEngineParamsSchema = z
  .object({
    fuseDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export type FirecrackerPopEngineParams = z.infer<typeof firecrackerPopEngineParamsSchema>;

export interface FirecrackerPopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly firecrackerImage: string;
  readonly bgImage: string;
}

export const DEFAULT_FIRECRACKER_POP_SKIN: FirecrackerPopSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#2A0708",
  centerButtonText: "点燃迎好运",
  firecrackerImage: "/assets/nano-banana/prop-firecracker.png",
  bgImage: "/assets/nano-banana/firecracker-pop-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveFirecrackerPopSkin(skin: Readonly<Record<string, string>>): FirecrackerPopSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FIRECRACKER_POP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FIRECRACKER_POP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FIRECRACKER_POP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FIRECRACKER_POP_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_FIRECRACKER_POP_SKIN.centerButtonText),
    firecrackerImage: skin["firecrackerImage"] !== undefined ? skin["firecrackerImage"]!.trim() : DEFAULT_FIRECRACKER_POP_SKIN.firecrackerImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_FIRECRACKER_POP_SKIN.bgImage,
  };
}

export const firecrackerPopManifest: GameEngineManifest = {
  engineId: parseEngineId("firecracker-pop"),
  name: "新春点鞭炮",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "点燃幸运引线，金光爆竹连响炸出新春好礼",
  display: { badgeLabel: "新春连响" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2A0708" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "点燃迎好运" },
    { key: "firecrackerImage", label: "鞭炮图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-firecracker.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/firecracker-pop-stage-bg.jpg" },
  ],
};

export const engineParamsSchema = firecrackerPopEngineParamsSchema;
