import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const marbleMazeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = marbleMazeEngineParamsSchema;
export type MarbleMazeEngineParams = z.infer<typeof marbleMazeEngineParamsSchema>;

export interface MarbleMazeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_MARBLE_MAZE_SKIN: MarbleMazeSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#34D399",
  themeBgTop: "#3B1F0E",
  themeBgBottom: "#140A05",
  propImage: "/assets/nano-banana/prop-glass-marble.png",
  bgImage: "/assets/nano-banana/marble-maze-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveMarbleMazeSkin(
  skin: Readonly<Record<string, string>>,
): MarbleMazeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MARBLE_MAZE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MARBLE_MAZE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MARBLE_MAZE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MARBLE_MAZE_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_MARBLE_MAZE_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_MARBLE_MAZE_SKIN.bgImage,
  };
}

export const marbleMazeManifest: GameEngineManifest = {
  engineId: parseEngineId("marble-maze"),
  name: "重力迷珠台",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "倾斜木质迷宫掌控滚珠重力方向，收集金星落入终点洞满 60 分解锁抽奖",
  display: { badgeLabel: "滚珠物理" },
  skinSlots: [
    { key: "themePrimary", label: "黄铜木框色", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "终点翡翠光", type: "color", required: true, defaultValue: "#34D399" },
    { key: "themeBgTop", label: "顶部木纹色", type: "color", required: true, defaultValue: "#3B1F0E" },
    { key: "themeBgBottom", label: "底部深木色", type: "color", required: true, defaultValue: "#140A05" },
    {
      key: "propImage",
      label: "玻璃弹珠图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-glass-marble.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/marble-maze-stage-bg.jpg",
    },
  ],
};
