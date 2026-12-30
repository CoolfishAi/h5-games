import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const pizzaSliceEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = pizzaSliceEngineParamsSchema;
export type PizzaSliceEngineParams = z.infer<typeof pizzaSliceEngineParamsSchema>;

export interface PizzaSliceSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly pizzaImage: string;
  readonly bgImage: string;
}

export const DEFAULT_PIZZA_SLICE_SKIN: PizzaSliceSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#FACC15",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#240905",
  pizzaImage: "/assets/nano-banana/prop-pizza-slice.png",
  bgImage: "/assets/nano-banana/pizza-slice-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolvePizzaSliceSkin(skin: Readonly<Record<string, string>>): PizzaSliceSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_PIZZA_SLICE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_PIZZA_SLICE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_PIZZA_SLICE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_PIZZA_SLICE_SKIN.themeBgBottom),
    pizzaImage: skin["pizzaImage"] !== undefined ? skin["pizzaImage"].trim() : DEFAULT_PIZZA_SLICE_SKIN.pizzaImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"].trim() : DEFAULT_PIZZA_SLICE_SKIN.bgImage,
  };
}

export const pizzaSliceManifest: GameEngineManifest = {
  engineId: parseEngineId("pizza-slice"),
  name: "极速披萨分切师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "沿黄金虚线利落切分窑烤披萨，连击满 60 分解锁抽奖",
  display: { badgeLabel: "披萨切配" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#DC2626" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7F1D1D" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#240905" },
    { key: "pizzaImage", label: "披萨图案", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-pizza-slice.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/pizza-slice-stage-bg.jpg" },
  ],
};
