import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const xiangqiEndgameEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = xiangqiEndgameEngineParamsSchema;
export type XiangqiEndgameEngineParams = z.infer<typeof xiangqiEndgameEngineParamsSchema>;

export interface XiangqiEndgameSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_XIANGQI_ENDGAME_SKIN: XiangqiEndgameSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1F0708",
  bgImage: "/assets/nano-banana/xiangqi-endgame-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveXiangqiEndgameSkin(
  skin: Readonly<Record<string, string>>,
): XiangqiEndgameSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_XIANGQI_ENDGAME_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_XIANGQI_ENDGAME_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_XIANGQI_ENDGAME_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_XIANGQI_ENDGAME_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_XIANGQI_ENDGAME_SKIN.bgImage,
  };
}

export const xiangqiEndgameManifest: GameEngineManifest = {
  engineId: parseEngineId("xiangqi-endgame"),
  name: "象棋残局破阵",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "5×6 九宫楚汉残局一步绝杀闯关，纯正车马炮兵帅规则实战破阵，满 60 分抽奖",
  display: { badgeLabel: "象棋残局" },
  skinSlots: [
    { key: "themePrimary", label: "楚汉赤金红", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "帅印鎏金色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1F0708" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/xiangqi-endgame-stage-bg.jpg" },
  ],
};
