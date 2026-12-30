import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const magicHatEngineParamsSchema = z
  .object({
    magicDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export type MagicHatEngineParams = z.infer<typeof magicHatEngineParamsSchema>;

export interface MagicHatSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly hatImage: string;
  readonly bgImage: string;
}

export const DEFAULT_MAGIC_HAT_SKIN: MagicHatSkinConfig = {
  themePrimary: "#9333EA",
  accentColor: "#FACC15",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F0728",
  centerButtonText: "挥棒变大奖",
  hatImage: "/assets/nano-banana/prop-magic-hat.png",
  bgImage: "/assets/nano-banana/magic-hat-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveMagicHatSkin(skin: Readonly<Record<string, string>>): MagicHatSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MAGIC_HAT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MAGIC_HAT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MAGIC_HAT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MAGIC_HAT_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_MAGIC_HAT_SKIN.centerButtonText),
    hatImage: skin["hatImage"] !== undefined ? skin["hatImage"]!.trim() : DEFAULT_MAGIC_HAT_SKIN.hatImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_MAGIC_HAT_SKIN.bgImage,
  };
}

export const magicHatManifest: GameEngineManifest = {
  engineId: parseEngineId("magic-hat"),
  name: "魔法礼帽变奖",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "轻点魔术棒敲击丝绒礼帽，星光绽放变出惊喜大奖",
  display: { badgeLabel: "魔术剧场" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#9333EA" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F0728" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "挥棒变大奖" },
    { key: "hatImage", label: "礼帽图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-magic-hat.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/magic-hat-stage-bg.jpg" },
  ],
};

export const engineParamsSchema = magicHatEngineParamsSchema;
