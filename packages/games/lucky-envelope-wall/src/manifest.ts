import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const luckyEnvelopeWallEngineParamsSchema = z
  .object({
    openDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export const engineParamsSchema = luckyEnvelopeWallEngineParamsSchema;

export type LuckyEnvelopeWallEngineParams = z.infer<typeof luckyEnvelopeWallEngineParamsSchema>;

export interface LuckyEnvelopeWallSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly sealColor: string;
  readonly bgImage: string;
}

export const DEFAULT_LUCKY_ENVELOPE_WALL_SKIN: LuckyEnvelopeWallSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#991B1B",
  themeBgBottom: "#3B0708",
  centerButtonText: "拆封锦鲤包",
  sealColor: "#FACC15",
  bgImage: "/assets/nano-banana/lucky-envelope-wall-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveLuckyEnvelopeWallSkin(skin: Readonly<Record<string, string>>): LuckyEnvelopeWallSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.centerButtonText),
    sealColor: pick(skin, "sealColor", DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.sealColor),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_LUCKY_ENVELOPE_WALL_SKIN.bgImage,
  };
}

export const luckyEnvelopeWallManifest: GameEngineManifest = {
  engineId: parseEngineId("lucky-envelope-wall"),
  name: "锦鲤红包墙",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "十二只金漆封口锦鲤红包，任选其一撕封揭晓即时惊喜",
  display: { badgeLabel: "12格红包墙" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#991B1B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#3B0708" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "拆封锦鲤包" },
    { key: "sealColor", label: "金封色", type: "color", required: false, defaultValue: "#FACC15" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/lucky-envelope-wall-stage-bg.jpg" },
  ],
};
