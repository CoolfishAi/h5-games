import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const pipeConnectEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = pipeConnectEngineParamsSchema;
export type PipeConnectEngineParams = z.infer<typeof pipeConnectEngineParamsSchema>;

export interface PipeConnectSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_PIPE_CONNECT_SKIN: PipeConnectSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FDE047",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#020617",
  bgImage: "/assets/nano-banana/pipe-connect-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolvePipeConnectSkin(skin: Readonly<Record<string, string>>): PipeConnectSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PIPE_CONNECT_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PIPE_CONNECT_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PIPE_CONNECT_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PIPE_CONNECT_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_PIPE_CONNECT_SKIN.bgImage,
  };
}

export const pipeConnectManifest: GameEngineManifest = {
  engineId: parseEngineId("pipe-connect"),
  name: "光路管道接通",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "点击旋转 4×4 能量管道接通黄金核心，满 50 分解锁抽奖",
  display: { badgeLabel: "管道接通" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#0EA5E9" },
    { key: "accentColor", label: "强调核心金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0C4A6E" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#020617" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/pipe-connect-stage-bg.jpg" },
  ],
};
