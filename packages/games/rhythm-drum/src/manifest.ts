import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const rhythmDrumEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = rhythmDrumEngineParamsSchema;
export type RhythmDrumEngineParams = z.infer<typeof rhythmDrumEngineParamsSchema>;

export interface RhythmDrumSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly drumImage: string;
  readonly bgImage: string;
}

export const DEFAULT_RHYTHM_DRUM_SKIN: RhythmDrumSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1E0810",
  drumImage: "/assets/nano-banana/prop-taiko-drum.png",
  bgImage: "/assets/nano-banana/rhythm-drum-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveRhythmDrumSkin(skin: Readonly<Record<string, string>>): RhythmDrumSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_RHYTHM_DRUM_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_RHYTHM_DRUM_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_RHYTHM_DRUM_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_RHYTHM_DRUM_SKIN.themeBgBottom),
    drumImage: skin["drumImage"] !== undefined ? skin["drumImage"].trim() : DEFAULT_RHYTHM_DRUM_SKIN.drumImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"].trim() : DEFAULT_RHYTHM_DRUM_SKIN.bgImage,
  };
}

export const rhythmDrumManifest: GameEngineManifest = {
  engineId: parseEngineId("rhythm-drum"),
  name: "国潮太鼓达人",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "按红咚蓝咔节拍敲击国潮大鼓，连击满 60 分解锁抽奖",
  display: { badgeLabel: "节拍击鼓" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#E11D48" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1E0810" },
    { key: "drumImage", label: "太鼓图案", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-taiko-drum.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/rhythm-drum-stage-bg.jpg" },
  ],
};
