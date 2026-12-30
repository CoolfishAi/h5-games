import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const burgerStackEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = burgerStackEngineParamsSchema;
export type BurgerStackEngineParams = z.infer<typeof burgerStackEngineParamsSchema>;

export interface BurgerStackSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly burgerImage: string;
  readonly bgImage: string;
}

export const DEFAULT_BURGER_STACK_SKIN: BurgerStackSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FACC15",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#240C04",
  burgerImage: "/assets/nano-banana/prop-burger-stack.png",
  bgImage: "/assets/nano-banana/burger-stack-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveBurgerStackSkin(skin: Readonly<Record<string, string>>): BurgerStackSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_BURGER_STACK_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_BURGER_STACK_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_BURGER_STACK_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_BURGER_STACK_SKIN.themeBgBottom),
    burgerImage: skin["burgerImage"] !== undefined ? skin["burgerImage"].trim() : DEFAULT_BURGER_STACK_SKIN.burgerImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"].trim() : DEFAULT_BURGER_STACK_SKIN.bgImage,
  };
}

export const burgerStackManifest: GameEngineManifest = {
  engineId: parseEngineId("burger-stack"),
  name: "巨无霸汉堡叠叠乐",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "滑动餐盘接住美味食材堆叠巨无霸，满 60 分解锁抽奖",
  display: { badgeLabel: "汉堡叠叠" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EA580C" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#240C04" },
    { key: "burgerImage", label: "汉堡图标", type: "image", required: false, defaultValue: "/assets/nano-banana/prop-burger-stack.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/burger-stack-stage-bg.jpg" },
  ],
};
