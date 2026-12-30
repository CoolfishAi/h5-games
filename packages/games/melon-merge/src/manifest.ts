import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const melonMergeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = melonMergeEngineParamsSchema;
export type MelonMergeEngineParams = z.infer<typeof melonMergeEngineParamsSchema>;

export interface MelonMergeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly melonImage: string;
  readonly bgImage: string;
}

export const DEFAULT_MELON_MERGE_SKIN: MelonMergeSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FACC15",
  themeBgTop: "#92400E",
  themeBgBottom: "#3B1A06",
  melonImage: "/assets/nano-banana/prop-golden-melon.png",
  bgImage: "/assets/nano-banana/melon-merge-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveMelonMergeSkin(skin: Readonly<Record<string, string>>): MelonMergeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MELON_MERGE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MELON_MERGE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MELON_MERGE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MELON_MERGE_SKIN.themeBgBottom),
    melonImage: skin["melonImage"] !== undefined ? skin["melonImage"]!.trim() : DEFAULT_MELON_MERGE_SKIN.melonImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_MELON_MERGE_SKIN.bgImage,
  };
}

export const melonMergeManifest: GameEngineManifest = {
  engineId: parseEngineId("melon-merge"),
  name: "合成大西瓜",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "定位投放同级水果碰撞升级，合成大西瓜满 60 分抽奖",
  display: { badgeLabel: "合成西瓜" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#16A34A" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#92400E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#3B1A06" },
    { key: "melonImage", label: "金西瓜图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-golden-melon.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/melon-merge-stage-bg.jpg" },
  ],
};
