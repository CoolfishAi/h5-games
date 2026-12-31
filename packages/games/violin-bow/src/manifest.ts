import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const violinBowEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = violinBowEngineParamsSchema;
export type ViolinBowEngineParams = z.infer<typeof violinBowEngineParamsSchema>;

export interface ViolinBowSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_VIOLIN_BOW_SKIN: ViolinBowSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#09071A",
  propImage: "/assets/nano-banana/prop-golden-violin.png",
  bgImage: "/assets/nano-banana/violin-bow-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveViolinBowSkin(
  skin: Readonly<Record<string, string>>,
): ViolinBowSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_VIOLIN_BOW_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_VIOLIN_BOW_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_VIOLIN_BOW_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_VIOLIN_BOW_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_VIOLIN_BOW_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_VIOLIN_BOW_SKIN.bgImage,
  };
}

export const violinBowManifest: GameEngineManifest = {
  engineId: parseEngineId("violin-bow"),
  name: "星空提琴手",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "金色音符与延音绸带沿 G/D/A/E 四弦坠落，按弦运弓斩获连击满 60 分抽奖",
  display: { badgeLabel: "星空提琴" },
  skinSlots: [
    { key: "themePrimary", label: "提琴琥珀金", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "星辉高光金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#09071A" },
    {
      key: "propImage",
      label: "金色提琴道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-golden-violin.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/violin-bow-stage-bg.jpg",
    },
  ],
};
