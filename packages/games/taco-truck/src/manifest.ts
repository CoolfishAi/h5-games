import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const tacoTruckEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = tacoTruckEngineParamsSchema;
export type TacoTruckEngineParams = z.infer<typeof tacoTruckEngineParamsSchema>;

export interface TacoTruckSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_TACO_TRUCK_SKIN: TacoTruckSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FDE047",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#1C0F0A",
  propImage: "/assets/nano-banana/prop-taco-shell.png",
  bgImage: "/assets/nano-banana/taco-truck-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveTacoTruckSkin(
  skin: Readonly<Record<string, string>>,
): TacoTruckSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TACO_TRUCK_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TACO_TRUCK_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TACO_TRUCK_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TACO_TRUCK_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_TACO_TRUCK_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_TACO_TRUCK_SKIN.bgImage,
  };
}

export const tacoTruckManifest: GameEngineManifest = {
  engineId: parseEngineId("taco-truck"),
  name: "街头塔可餐车",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "按街头客单在黄金玉米饼上依次铺入 3 层风味馅料，热辣出餐叠连击满 60 分抽奖",
  display: { badgeLabel: "塔可餐车" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EA580C" },
    { key: "accentColor", label: "玉米金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1C0F0A" },
    {
      key: "propImage",
      label: "塔可脆壳道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-taco-shell.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/taco-truck-stage-bg.jpg",
    },
  ],
};
