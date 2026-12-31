import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const bowlingStrikeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = bowlingStrikeEngineParamsSchema;
export type BowlingStrikeEngineParams = z.infer<typeof bowlingStrikeEngineParamsSchema>;

export interface BowlingStrikeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly ballImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BOWLING_STRIKE_SKIN: BowlingStrikeSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#22D3EE",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F172A",
  ballImage: "/assets/nano-banana/prop-bowling-ball.png",
  bgImage: "/assets/nano-banana/bowling-strike-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBowlingStrikeSkin(skin: Readonly<Record<string, string>>): BowlingStrikeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BOWLING_STRIKE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BOWLING_STRIKE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BOWLING_STRIKE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BOWLING_STRIKE_SKIN.themeBgBottom),
    ballImage: skin["ballImage"] !== undefined ? skin["ballImage"]!.trim() : DEFAULT_BOWLING_STRIKE_SKIN.ballImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_BOWLING_STRIKE_SKIN.bgImage,
  };
}

export const bowlingStrikeManifest: GameEngineManifest = {
  engineId: parseEngineId("bowling-strike"),
  name: "霓虹保龄球",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "瞄准球道轻触投球，击倒十瓶拿全中暴击满 60 分抽奖",
  display: { badgeLabel: "全中暴击" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "ballImage", label: "保龄球图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-bowling-ball.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/bowling-strike-stage-bg.jpg" },
  ],
};
