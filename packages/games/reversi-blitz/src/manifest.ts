import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const reversiBlitzEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = reversiBlitzEngineParamsSchema;
export type ReversiBlitzEngineParams = z.infer<typeof reversiBlitzEngineParamsSchema>;

export interface ReversiBlitzSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_REVERSI_BLITZ_SKIN: ReversiBlitzSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FACC15",
  themeBgTop: "#064E3B",
  themeBgBottom: "#06181A",
  bgImage: "/assets/nano-banana/reversi-blitz-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveReversiBlitzSkin(
  skin: Readonly<Record<string, string>>,
): ReversiBlitzSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_REVERSI_BLITZ_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_REVERSI_BLITZ_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_REVERSI_BLITZ_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_REVERSI_BLITZ_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_REVERSI_BLITZ_SKIN.bgImage,
  };
}

export const reversiBlitzManifest: GameEngineManifest = {
  engineId: parseEngineId("reversi-blitz"),
  name: "极速黑白翻转棋",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "4×4 迷你翻转棋夹击翻盘，翻转金子连击满 50 分抽奖",
  display: { badgeLabel: "迷你翻转棋" },
  skinSlots: [
    { key: "themePrimary", label: "棋盘翡翠色", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "金子强调色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#06181A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/reversi-blitz-stage-bg.jpg" },
  ],
};
