import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const minesSweepEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = minesSweepEngineParamsSchema;
export type MinesSweepEngineParams = z.infer<typeof minesSweepEngineParamsSchema>;

export interface MinesSweepSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_MINES_SWEEP_SKIN: MinesSweepSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FACC15",
  themeBgTop: "#064E3B",
  themeBgBottom: "#022C22",
  bgImage: "/assets/nano-banana/mines-sweep-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveMinesSweepSkin(skin: Readonly<Record<string, string>>): MinesSweepSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MINES_SWEEP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MINES_SWEEP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MINES_SWEEP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MINES_SWEEP_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_MINES_SWEEP_SKIN.bgImage,
  };
}

export const minesSweepManifest: GameEngineManifest = {
  engineId: parseEngineId("mines-sweep"),
  name: "宝石避雷寻宝",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "翻开晶石安全格避开暗雷，连续挖宝满 50 分抽奖",
  display: { badgeLabel: "寻宝扫雷" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#022C22" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/mines-sweep-stage-bg.jpg" },
  ],
};
