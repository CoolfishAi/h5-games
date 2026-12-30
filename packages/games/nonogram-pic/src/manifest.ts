import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const nonogramPicEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = nonogramPicEngineParamsSchema;
export type NonogramPicEngineParams = z.infer<typeof nonogramPicEngineParamsSchema>;

export interface NonogramPicSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_NONOGRAM_PIC_SKIN: NonogramPicSkinConfig = {
  themePrimary: "#8B5CF6",
  accentColor: "#38BDF8",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0F0728",
  bgImage: "/assets/nano-banana/nonogram-pic-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fallback: string): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveNonogramPicSkin(skin: Readonly<Record<string, string>>): NonogramPicSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_NONOGRAM_PIC_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_NONOGRAM_PIC_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_NONOGRAM_PIC_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_NONOGRAM_PIC_SKIN.themeBgBottom),
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_NONOGRAM_PIC_SKIN.bgImage,
  };
}

export const nonogramPicManifest: GameEngineManifest = {
  engineId: parseEngineId("nonogram-pic"),
  name: "像素绘图数织",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "依据行列数字线索点亮 5×5 像素画，满 50 分解锁抽奖",
  display: { badgeLabel: "5×5数织" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#8B5CF6" },
    { key: "accentColor", label: "强调亮蓝", type: "color", required: true, defaultValue: "#38BDF8" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0F0728" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/nonogram-pic-stage-bg.jpg" },
  ],
};
