import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const baseballHomerunEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = baseballHomerunEngineParamsSchema;
export type BaseballHomerunEngineParams = z.infer<typeof baseballHomerunEngineParamsSchema>;

export interface BaseballHomerunSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly batImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BASEBALL_HOMERUN_SKIN: BaseballHomerunSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#065F46",
  themeBgBottom: "#071625",
  batImage: "/assets/nano-banana/prop-baseball-bat.png",
  bgImage: "/assets/nano-banana/baseball-homerun-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBaseballHomerunSkin(skin: Readonly<Record<string, string>>): BaseballHomerunSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BASEBALL_HOMERUN_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BASEBALL_HOMERUN_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BASEBALL_HOMERUN_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BASEBALL_HOMERUN_SKIN.themeBgBottom),
    batImage: skin["batImage"] !== undefined ? skin["batImage"]!.trim() : DEFAULT_BASEBALL_HOMERUN_SKIN.batImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_BASEBALL_HOMERUN_SKIN.bgImage,
  };
}

export const baseballHomerunManifest: GameEngineManifest = {
  engineId: parseEngineId("baseball-homerun"),
  name: "棒球全垒打",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "看准好球带挥棒击球，轰出金色全垒打满 60 分抽奖",
  display: { badgeLabel: "全垒打击" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#D97706" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#065F46" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#071625" },
    { key: "batImage", label: "棒球棒图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-baseball-bat.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/baseball-homerun-stage-bg.jpg" },
  ],
};
