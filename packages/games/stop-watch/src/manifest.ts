import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const stopWatchEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = stopWatchEngineParamsSchema;
export type StopWatchEngineParams = z.infer<typeof stopWatchEngineParamsSchema>;

export interface StopWatchSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_STOP_WATCH_SKIN: StopWatchSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FACC15",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#020617",
  bgImage: "/assets/nano-banana/stop-watch-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveStopWatchSkin(skin: Readonly<Record<string, string>>): StopWatchSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_STOP_WATCH_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_STOP_WATCH_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_STOP_WATCH_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_STOP_WATCH_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_STOP_WATCH_SKIN.bgImage,
  };
}

export const stopWatchManifest: GameEngineManifest = {
  engineId: parseEngineId("stop-watch"),
  name: "挑战十秒整",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "在目标毫秒区间精准急停，误差越小得分越高满 60 分抽奖",
  display: { badgeLabel: "精准卡点" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#020617" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/stop-watch-stage-bg.jpg" },
  ],
};
