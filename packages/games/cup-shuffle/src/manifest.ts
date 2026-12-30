import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const cupShuffleEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = cupShuffleEngineParamsSchema;
export type CupShuffleEngineParams = z.infer<typeof cupShuffleEngineParamsSchema>;

export interface CupShuffleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_CUP_SHUFFLE_SKIN: CupShuffleSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#78350F",
  themeBgBottom: "#1C0A00",
  bgImage: "/assets/nano-banana/cup-shuffle-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCupShuffleSkin(skin: Readonly<Record<string, string>>): CupShuffleSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CUP_SHUFFLE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CUP_SHUFFLE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CUP_SHUFFLE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CUP_SHUFFLE_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_CUP_SHUFFLE_SKIN.bgImage,
  };
}

export const cupShuffleManifest: GameEngineManifest = {
  engineId: parseEngineId("cup-shuffle"),
  name: "三杯猜球王",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "盯紧金球快速洗牌后的位置，连中满 50 分抽奖",
  display: { badgeLabel: "眼力挑战" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#78350F" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1C0A00" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/cup-shuffle-stage-bg.jpg" },
  ],
};
