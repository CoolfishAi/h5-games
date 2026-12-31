import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const surfWaveEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = surfWaveEngineParamsSchema;
export type SurfWaveEngineParams = z.infer<typeof surfWaveEngineParamsSchema>;

export interface SurfWaveSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly surfImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SURF_WAVE_SKIN: SurfWaveSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#FDE047",
  themeBgTop: "#0E7490",
  themeBgBottom: "#062030",
  surfImage: "/assets/nano-banana/sprite-surf-board.png",
  bgImage: "/assets/nano-banana/surf-wave-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSurfWaveSkin(skin: Readonly<Record<string, string>>): SurfWaveSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SURF_WAVE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SURF_WAVE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SURF_WAVE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SURF_WAVE_SKIN.themeBgBottom),
    surfImage: skin["surfImage"] !== undefined ? skin["surfImage"]!.trim() : DEFAULT_SURF_WAVE_SKIN.surfImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SURF_WAVE_SKIN.bgImage,
  };
}

export const surfWaveManifest: GameEngineManifest = {
  engineId: parseEngineId("surf-wave"),
  name: "夏日冲浪狂飙",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "上下切浪拾取金贝壳飞跃浮标跳台，满 60 分解锁抽奖",
  display: { badgeLabel: "冲浪60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "强调黄", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0E7490" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#062030" },
    { key: "surfImage", label: "冲浪角色图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-surf-board.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/surf-wave-stage-bg.jpg" },
  ],
};
