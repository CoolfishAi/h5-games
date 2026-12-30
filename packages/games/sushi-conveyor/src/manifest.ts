import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const sushiConveyorEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = sushiConveyorEngineParamsSchema;
export type SushiConveyorEngineParams = z.infer<typeof sushiConveyorEngineParamsSchema>;

export interface SushiConveyorSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly sushiImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SUSHI_CONVEYOR_SKIN: SushiConveyorSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FDE047",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#290F06",
  sushiImage: "/assets/nano-banana/prop-sushi-plate.png",
  bgImage: "/assets/nano-banana/sushi-conveyor-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveSushiConveyorSkin(skin: Readonly<Record<string, string>>): SushiConveyorSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SUSHI_CONVEYOR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SUSHI_CONVEYOR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SUSHI_CONVEYOR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SUSHI_CONVEYOR_SKIN.themeBgBottom),
    sushiImage: skin["sushiImage"] !== undefined ? skin["sushiImage"]!.trim() : DEFAULT_SUSHI_CONVEYOR_SKIN.sushiImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_SUSHI_CONVEYOR_SKIN.bgImage,
  };
}

export const sushiConveyorManifest: GameEngineManifest = {
  engineId: parseEngineId("sushi-conveyor"),
  name: "回转寿司接单",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "按上方订单点击传送带对应寿司盘，满 60 分抽大奖",
  display: { badgeLabel: "寿司速配" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EA580C" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#290F06" },
    { key: "sushiImage", label: "寿司图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-sushi-plate.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/sushi-conveyor-stage-bg.jpg" },
  ],
};
