import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const engineParamsSchema = z
  .object({
    drawDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const pearlOysterEngineParamsSchema = engineParamsSchema;
export type PearlOysterEngineParams = z.infer<typeof engineParamsSchema>;

export interface PearlOysterSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly oysterImage: string;
  readonly bgImage: string;
}

export const DEFAULT_PEARL_OYSTER_SKIN: PearlOysterSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FDE68A",
  themeBgTop: "#0E4D64",
  themeBgBottom: "#061E2B",
  centerButtonText: "轻启幸运珠贝",
  oysterImage: "/assets/nano-banana/prop-pearl-oyster.png",
  bgImage: "/assets/nano-banana/pearl-oyster-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolvePearlOysterSkin(
  skin: Readonly<Record<string, string>>,
): PearlOysterSkinConfig {
  const rawOysterImage = skin["oysterImage"];
  const rawBgImage = skin["bgImage"];
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PEARL_OYSTER_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PEARL_OYSTER_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PEARL_OYSTER_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PEARL_OYSTER_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_PEARL_OYSTER_SKIN.centerButtonText),
    oysterImage:
      rawOysterImage !== undefined ? rawOysterImage.trim() : DEFAULT_PEARL_OYSTER_SKIN.oysterImage,
    bgImage: rawBgImage !== undefined ? rawBgImage.trim() : DEFAULT_PEARL_OYSTER_SKIN.bgImage,
  };
}

export const pearlOysterManifest: GameEngineManifest = {
  engineId: parseEngineId("pearl-oyster"),
  name: "深海开贝寻珠",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "轻触深海珠光大贝壳，气泡涌动绽放夜明珠开启大奖",
  display: { badgeLabel: "深海开贝" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "珠光金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0E4D64" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#061E2B" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "轻启幸运珠贝" },
    {
      key: "oysterImage",
      label: "珠贝道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-pearl-oyster.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/pearl-oyster-stage-bg.jpg",
    },
  ],
};
