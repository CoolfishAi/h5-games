import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const pingpongRallyEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = pingpongRallyEngineParamsSchema;
export type PingpongRallyEngineParams = z.infer<typeof pingpongRallyEngineParamsSchema>;

export interface PingpongRallySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly paddleImage: string;
  readonly bgImage: string;
}

export const DEFAULT_PINGPONG_RALLY_SKIN: PingpongRallySkinConfig = {
  themePrimary: "#EF4444",
  accentColor: "#FDE047",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#091538",
  paddleImage: "/assets/nano-banana/prop-pingpong-paddle.png",
  bgImage: "/assets/nano-banana/pingpong-rally-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolvePingpongRallySkin(skin: Readonly<Record<string, string>>): PingpongRallySkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PINGPONG_RALLY_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PINGPONG_RALLY_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PINGPONG_RALLY_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PINGPONG_RALLY_SKIN.themeBgBottom),
    paddleImage: skin["paddleImage"] !== undefined ? skin["paddleImage"]!.trim() : DEFAULT_PINGPONG_RALLY_SKIN.paddleImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_PINGPONG_RALLY_SKIN.bgImage,
  };
}

export const pingpongRallyManifest: GameEngineManifest = {
  engineId: parseEngineId("pingpong-rally"),
  name: "极速乒乓对决",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "滑动球拍对拉回球，触发金色扣杀连击满 60 分抽奖",
  display: { badgeLabel: "乒乓竞技" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EF4444" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#091538" },
    { key: "paddleImage", label: "乒乓球拍图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-pingpong-paddle.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/pingpong-rally-stage-bg.jpg" },
  ],
};
