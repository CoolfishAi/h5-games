import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const rocketDodgeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = rocketDodgeEngineParamsSchema;
export type RocketDodgeEngineParams = z.infer<typeof rocketDodgeEngineParamsSchema>;

export interface RocketDodgeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly rocketImage: string;
  readonly bgImage: string;
}

export const DEFAULT_ROCKET_DODGE_SKIN: RocketDodgeSkinConfig = {
  themePrimary: "#6366F1",
  accentColor: "#38BDF8",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#020617",
  rocketImage: "/assets/nano-banana/sprite-rocket-ship.png",
  bgImage: "/assets/nano-banana/rocket-dodge-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveRocketDodgeSkin(skin: Readonly<Record<string, string>>): RocketDodgeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_ROCKET_DODGE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_ROCKET_DODGE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_ROCKET_DODGE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_ROCKET_DODGE_SKIN.themeBgBottom),
    rocketImage: skin["rocketImage"] !== undefined ? skin["rocketImage"]!.trim() : DEFAULT_ROCKET_DODGE_SKIN.rocketImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_ROCKET_DODGE_SKIN.bgImage,
  };
}

export const rocketDodgeManifest: GameEngineManifest = {
  engineId: parseEngineId("rocket-dodge"),
  name: "火箭躲陨石",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "左右滑动控制火箭避开陨石拾取金星，满 55 分抽奖",
  display: { badgeLabel: "星际穿行" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#6366F1" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#38BDF8" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#020617" },
    { key: "rocketImage", label: "火箭图", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-rocket-ship.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/rocket-dodge-stage-bg.jpg" },
  ],
};
