import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const engineParamsSchema = z
  .object({
    drawDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const vinylSpinEngineParamsSchema = engineParamsSchema;
export type VinylSpinEngineParams = z.infer<typeof engineParamsSchema>;

export interface VinylSpinSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly vinylImage: string;
  readonly bgImage: string;
}

export const DEFAULT_VINYL_SPIN_SKIN: VinylSpinSkinConfig = {
  themePrimary: "#9333EA",
  accentColor: "#FACC15",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F0728",
  centerButtonText: "落针旋转开奖",
  vinylImage: "/assets/nano-banana/prop-vinyl-record.png",
  bgImage: "/assets/nano-banana/vinyl-spin-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveVinylSpinSkin(
  skin: Readonly<Record<string, string>>,
): VinylSpinSkinConfig {
  const rawVinylImage = skin["vinylImage"];
  const rawBgImage = skin["bgImage"];
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_VINYL_SPIN_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_VINYL_SPIN_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_VINYL_SPIN_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_VINYL_SPIN_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_VINYL_SPIN_SKIN.centerButtonText),
    vinylImage:
      rawVinylImage !== undefined ? rawVinylImage.trim() : DEFAULT_VINYL_SPIN_SKIN.vinylImage,
    bgImage: rawBgImage !== undefined ? rawBgImage.trim() : DEFAULT_VINYL_SPIN_SKIN.bgImage,
  };
}

export const vinylSpinManifest: GameEngineManifest = {
  engineId: parseEngineId("vinyl-spin"),
  name: "复古黑胶点唱机",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "拨动黄金唱臂落针旋转黑胶，音波律动定格专属大奖音轨",
  display: { badgeLabel: "黑胶点唱" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#9333EA" },
    { key: "accentColor", label: "唱针金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F0728" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "落针旋转开奖" },
    {
      key: "vinylImage",
      label: "黑胶唱片图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-vinyl-record.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/vinyl-spin-stage-bg.jpg",
    },
  ],
};
