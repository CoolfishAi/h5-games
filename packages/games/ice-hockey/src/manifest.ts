import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const iceHockeyEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = iceHockeyEngineParamsSchema;
export type IceHockeyEngineParams = z.infer<typeof iceHockeyEngineParamsSchema>;

export interface IceHockeySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_ICE_HOCKEY_SKIN: IceHockeySkinConfig = {
  themePrimary: "#06B6D4",
  accentColor: "#FDE047",
  themeBgTop: "#0E7490",
  themeBgBottom: "#082F49",
  bgImage: "/assets/nano-banana/ice-hockey-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveIceHockeySkin(skin: Readonly<Record<string, string>>): IceHockeySkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_ICE_HOCKEY_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_ICE_HOCKEY_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_ICE_HOCKEY_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_ICE_HOCKEY_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_ICE_HOCKEY_SKIN.bgImage,
  };
}

export const iceHockeyManifest: GameEngineManifest = {
  engineId: parseEngineId("ice-hockey"),
  name: "桌面冰球",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "拖动球拍击打发光冰球攻破球门，满 50 分解锁抽奖",
  display: { badgeLabel: "极速攻防" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#06B6D4" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#0E7490" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#082F49" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/ice-hockey-stage-bg.jpg" },
  ],
};
