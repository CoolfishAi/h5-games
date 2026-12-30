import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const emojiEquationEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = emojiEquationEngineParamsSchema;
export type EmojiEquationEngineParams = z.infer<typeof emojiEquationEngineParamsSchema>;

export interface EmojiEquationSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_EMOJI_EQUATION_SKIN: EmojiEquationSkinConfig = {
  themePrimary: "#2563EB",
  accentColor: "#FDE047",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#0B1120",
  bgImage: "/assets/nano-banana/emoji-equation-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveEmojiEquationSkin(skin: Readonly<Record<string, string>>): EmojiEquationSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_EMOJI_EQUATION_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_EMOJI_EQUATION_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_EMOJI_EQUATION_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_EMOJI_EQUATION_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_EMOJI_EQUATION_SKIN.bgImage,
  };
}

export const emojiEquationManifest: GameEngineManifest = {
  engineId: parseEngineId("emoji-equation"),
  name: "符号速算王",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "看图推导神秘符号数值，选对满 60 分解锁抽奖",
  display: { badgeLabel: "趣味口算" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#2563EB" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B1120" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/emoji-equation-stage-bg.jpg" },
  ],
};
