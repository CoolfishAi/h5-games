import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const catCafeEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = catCafeEngineParamsSchema;
export type CatCafeEngineParams = z.infer<typeof catCafeEngineParamsSchema>;

export interface CatCafeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly catImage: string;
  readonly bgImage: string;
}

export const DEFAULT_CAT_CAFE_SKIN: CatCafeSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE047",
  themeBgTop: "#831843",
  themeBgBottom: "#2B0A22",
  catImage: "/assets/nano-banana/sprite-cafe-cat.png",
  bgImage: "/assets/nano-banana/cat-cafe-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveCatCafeSkin(skin: Readonly<Record<string, string>>): CatCafeSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_CAT_CAFE_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_CAT_CAFE_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_CAT_CAFE_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_CAT_CAFE_SKIN.themeBgBottom),
    catImage: skin["catImage"] !== undefined ? skin["catImage"].trim() : DEFAULT_CAT_CAFE_SKIN.catImage,
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"].trim() : DEFAULT_CAT_CAFE_SKIN.bgImage,
  };
}

export const catCafeManifest: GameEngineManifest = {
  engineId: parseEngineId("cat-cafe"),
  name: "喵星甜品屋",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "看准萌猫点单气泡快速送上小鱼干与甜品，满 50 分抽奖",
  display: { badgeLabel: "萌猫配餐" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#831843" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#2B0A22" },
    { key: "catImage", label: "萌猫头像", type: "image", required: false, defaultValue: "/assets/nano-banana/sprite-cafe-cat.png" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/cat-cafe-stage-bg.jpg" },
  ],
};
