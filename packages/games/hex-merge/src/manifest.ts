import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const hexMergeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = hexMergeEngineParamsSchema;
export type HexMergeEngineParams = z.infer<typeof hexMergeEngineParamsSchema>;

export interface HexMergeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_HEX_MERGE_SKIN: HexMergeSkinConfig = {
  themePrimary: "#F59E0B",
  accentColor: "#38BDF8",
  themeBgTop: "#451A03",
  themeBgBottom: "#120905",
  bgImage: "/assets/nano-banana/hex-merge-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveHexMergeSkin(
  skin: Readonly<Record<string, string>>,
): HexMergeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_HEX_MERGE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_HEX_MERGE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_HEX_MERGE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_HEX_MERGE_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_HEX_MERGE_SKIN.bgImage,
  };
}

export const hexMergeManifest: GameEngineManifest = {
  engineId: parseEngineId("hex-merge"),
  name: "蜂巢六边合成",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "19 格六边形蜂巢盘点击同阶连通块合成升阶宝石，满 50 分抽奖",
  display: { badgeLabel: "蜂巢合成" },
  skinSlots: [
    { key: "themePrimary", label: "琥珀蜂巢金", type: "color", required: true, defaultValue: "#F59E0B" },
    { key: "accentColor", label: "星晶霓虹蓝", type: "color", required: true, defaultValue: "#38BDF8" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#451A03" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#120905" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/hex-merge-stage-bg.jpg" },
  ],
};
