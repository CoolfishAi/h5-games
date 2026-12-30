import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const snakeFeastEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = snakeFeastEngineParamsSchema;
export type SnakeFeastEngineParams = z.infer<typeof snakeFeastEngineParamsSchema>;

export interface SnakeFeastSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_SNAKE_FEAST_SKIN: SnakeFeastSkinConfig = {
  themePrimary: "#10B981",
  accentColor: "#FACC15",
  themeBgTop: "#064E3B",
  themeBgBottom: "#022C22",
  bgImage: "/assets/nano-banana/snake-feast-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSnakeFeastSkin(skin: Readonly<Record<string, string>>): SnakeFeastSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SNAKE_FEAST_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SNAKE_FEAST_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SNAKE_FEAST_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SNAKE_FEAST_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SNAKE_FEAST_SKIN.bgImage,
  };
}

export const snakeFeastManifest: GameEngineManifest = {
  engineId: parseEngineId("snake-feast"),
  name: "贪吃蛇盛宴",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "滑动或方向键操控霓虹小蛇吞吃金果，满 60 分抽奖",
  display: { badgeLabel: "霓虹贪吃" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#10B981" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#064E3B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#022C22" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/snake-feast-stage-bg.jpg" },
  ],
};
