import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tetrisDropEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = tetrisDropEngineParamsSchema;
export type TetrisDropEngineParams = z.infer<typeof tetrisDropEngineParamsSchema>;

export interface TetrisDropSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_TETRIS_DROP_SKIN: TetrisDropSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#22D3EE",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F172A",
  bgImage: "/assets/nano-banana/tetris-drop-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveTetrisDropSkin(skin: Readonly<Record<string, string>>): TetrisDropSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TETRIS_DROP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TETRIS_DROP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TETRIS_DROP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TETRIS_DROP_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_TETRIS_DROP_SKIN.bgImage,
  };
}

export const tetrisDropManifest: GameEngineManifest = {
  engineId: parseEngineId("tetris-drop"),
  name: "霓虹方块消行",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "左右移动并速降霓虹方块填满整行，满 60 分抽奖",
  display: { badgeLabel: "方块消行" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F172A" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/tetris-drop-stage-bg.jpg" },
  ],
};
