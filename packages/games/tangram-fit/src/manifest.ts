import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tangramFitEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = tangramFitEngineParamsSchema;
export type TangramFitEngineParams = z.infer<typeof tangramFitEngineParamsSchema>;

export interface TangramFitSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_TANGRAM_FIT_SKIN: TangramFitSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FDE047",
  themeBgTop: "#4C0519",
  themeBgBottom: "#170718",
  bgImage: "/assets/nano-banana/tangram-fit-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveTangramFitSkin(
  skin: Readonly<Record<string, string>>,
): TangramFitSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TANGRAM_FIT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TANGRAM_FIT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TANGRAM_FIT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TANGRAM_FIT_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_TANGRAM_FIT_SKIN.bgImage,
  };
}

export const tangramFitManifest: GameEngineManifest = {
  engineId: parseEngineId("tangram-fit"),
  name: "国潮七巧板拼影",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "旋转拼接彩块填满国潮几何剪影，连闯满 50 分抽奖",
  display: { badgeLabel: "几何拼影" },
  skinSlots: [
    { key: "themePrimary", label: "国潮朱红主色", type: "color", required: true, defaultValue: "#E11D48" },
    { key: "accentColor", label: "流光金边色", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#4C0519" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#170718" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/tangram-fit-stage-bg.jpg" },
  ],
};
