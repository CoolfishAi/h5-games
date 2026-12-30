import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tarotOracleEngineParamsSchema = z
  .object({
    flipDurationMs: z.number().int().min(700).max(3200).optional(),
  })
  .strict();

export type TarotOracleEngineParams = z.infer<typeof tarotOracleEngineParamsSchema>;

export interface TarotOracleSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly cardBackImage: string;
  readonly foilColor: string;
  readonly bgImage: string;
}

export const DEFAULT_TAROT_ORACLE_SKIN: TarotOracleSkinConfig = {
  themePrimary: "#7C3AED",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#0B061D",
  centerButtonText: "抽取星运牌",
  cardBackImage: "/assets/nano-banana/tarot-card-back.jpg",
  foilColor: "#FACC15",
  bgImage: "/assets/nano-banana/tarot-oracle-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export function resolveTarotOracleSkin(skin: Readonly<Record<string, string>>): TarotOracleSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TAROT_ORACLE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TAROT_ORACLE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TAROT_ORACLE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TAROT_ORACLE_SKIN.themeBgBottom),
    centerButtonText: pick(skin, "centerButtonText", DEFAULT_TAROT_ORACLE_SKIN.centerButtonText),
    cardBackImage: skin["cardBackImage"] !== undefined ? skin["cardBackImage"]!.trim() : DEFAULT_TAROT_ORACLE_SKIN.cardBackImage,
    foilColor: pick(skin, "foilColor", DEFAULT_TAROT_ORACLE_SKIN.foilColor),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_TAROT_ORACLE_SKIN.bgImage,
  };
}

export const tarotOracleManifest: GameEngineManifest = {
  engineId: parseEngineId("tarot-oracle"),
  name: "星运塔罗占卜",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "五张鎏金星象牌任选其一，翻开今日专属幸运礼遇",
  display: { badgeLabel: "星象占卜" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#7C3AED" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B061D" },
    { key: "centerButtonText", label: "按钮文案", type: "text", required: false, defaultValue: "抽取星运牌" },
    { key: "cardBackImage", label: "牌背图", type: "image", required: false, defaultValue: "/assets/nano-banana/tarot-card-back.jpg" },
    { key: "foilColor", label: "烫金边色", type: "color", required: false, defaultValue: "#FACC15" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/tarot-oracle-stage-bg.jpg" },
  ],
};

export const engineParamsSchema = tarotOracleEngineParamsSchema;
