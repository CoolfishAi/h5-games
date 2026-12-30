import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const simonBeatsEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = simonBeatsEngineParamsSchema;
export type SimonBeatsEngineParams = z.infer<typeof simonBeatsEngineParamsSchema>;

export interface SimonBeatsSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_SIMON_BEATS_SKIN: SimonBeatsSkinConfig = {
  themePrimary: "#8B5CF6",
  accentColor: "#22D3EE",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0F172A",
  bgImage: "/assets/nano-banana/simon-beats-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSimonBeatsSkin(skin: Readonly<Record<string, string>>): SimonBeatsSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SIMON_BEATS_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SIMON_BEATS_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SIMON_BEATS_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SIMON_BEATS_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SIMON_BEATS_SKIN.bgImage,
  };
}

export const simonBeatsManifest: GameEngineManifest = {
  engineId: parseEngineId("simon-beats"),
  name: "霓虹记忆节拍",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按闪烁顺序复现四色节拍灯，满 60 分解锁抽奖",
  display: { badgeLabel: "记忆节拍" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#8B5CF6" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/simon-beats-stage-bg.jpg" },
  ],
};
