import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const coffeeLatteEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = coffeeLatteEngineParamsSchema;
export type CoffeeLatteEngineParams = z.infer<typeof coffeeLatteEngineParamsSchema>;

export interface CoffeeLatteSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly cupImage: string;
  readonly bgImage: string;
}

export const DEFAULT_COFFEE_LATTE_SKIN: CoffeeLatteSkinConfig = {
  themePrimary: "#B45309",
  accentColor: "#FDE68A",
  themeBgTop: "#451A03",
  themeBgBottom: "#180B04",
  cupImage: "/assets/nano-banana/prop-latte-cup.png",
  bgImage: "/assets/nano-banana/coffee-latte-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCoffeeLatteSkin(skin: Readonly<Record<string, string>>): CoffeeLatteSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_COFFEE_LATTE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_COFFEE_LATTE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_COFFEE_LATTE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_COFFEE_LATTE_SKIN.themeBgBottom),
    cupImage: skin["cupImage"] !== undefined ? skin["cupImage"].trim() : DEFAULT_COFFEE_LATTE_SKIN.cupImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"].trim() : DEFAULT_COFFEE_LATTE_SKIN.bgImage,
  };
}

export const coffeeLatteManifest: GameEngineManifest = {
  engineId: parseEngineId("coffee-latte"),
  name: "咖啡拉花大师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "精准控奶停在黄金奶泡区并点亮拉花节点，满 50 分抽奖",
  display: { badgeLabel: "咖啡拉花" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#B45309" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#451A03" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#180B04" },
    { key: "cupImage", label: "咖啡杯图", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-latte-cup.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/coffee-latte-stage-bg.jpg" },
  ],
};
