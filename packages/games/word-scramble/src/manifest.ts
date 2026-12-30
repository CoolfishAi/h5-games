import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const wordScrambleEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = wordScrambleEngineParamsSchema;
export type WordScrambleEngineParams = z.infer<typeof wordScrambleEngineParamsSchema>;

export interface WordScrambleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_WORD_SCRAMBLE_SKIN: WordScrambleSkinConfig = {
  themePrimary: "#E11D48",
  accentColor: "#FDE68A",
  themeBgTop: "#881337",
  themeBgBottom: "#2D0614",
  bgImage: "/assets/nano-banana/word-scramble-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveWordScrambleSkin(skin: Readonly<Record<string, string>>): WordScrambleSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_WORD_SCRAMBLE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_WORD_SCRAMBLE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_WORD_SCRAMBLE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_WORD_SCRAMBLE_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_WORD_SCRAMBLE_SKIN.bgImage,
  };
}

export const wordScrambleManifest: GameEngineManifest = {
  engineId: parseEngineId("word-scramble"),
  name: "成语拼字乐",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按顺序点击四字吉祥成语，满 60 分赢新春好礼",
  display: { badgeLabel: "国学拼字" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#E11D48" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#881337" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2D0614" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/word-scramble-stage-bg.jpg" },
  ],
};
