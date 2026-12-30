import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const mazeRunnerEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = mazeRunnerEngineParamsSchema;
export type MazeRunnerEngineParams = z.infer<typeof mazeRunnerEngineParamsSchema>;

export interface MazeRunnerSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_MAZE_RUNNER_SKIN: MazeRunnerSkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#F472B6",
  themeBgTop: "#083344",
  themeBgBottom: "#020617",
  bgImage: "/assets/nano-banana/maze-runner-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveMazeRunnerSkin(skin: Readonly<Record<string, string>>): MazeRunnerSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_MAZE_RUNNER_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_MAZE_RUNNER_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_MAZE_RUNNER_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_MAZE_RUNNER_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_MAZE_RUNNER_SKIN.bgImage,
  };
}

export const mazeRunnerManifest: GameEngineManifest = {
  engineId: parseEngineId("maze-runner"),
  name: "霓虹迷宫逃脱",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "穿梭 7×7 霓虹迷宫拾取宝石直奔传送门，满 50 分抽奖",
  display: { badgeLabel: "迷宫逃脱" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "强调霓虹粉", type: "color", required: true, defaultValue: "#F472B6" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#083344" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#020617" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/maze-runner-stage-bg.jpg" },
  ],
};
