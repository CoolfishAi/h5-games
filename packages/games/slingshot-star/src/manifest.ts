import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const slingshotStarEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = slingshotStarEngineParamsSchema;
export type SlingshotStarEngineParams = z.infer<typeof slingshotStarEngineParamsSchema>;

export interface SlingshotStarSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_SLINGSHOT_STAR_SKIN: SlingshotStarSkinConfig = {
  themePrimary: "#6366F1",
  accentColor: "#22D3EE",
  themeBgTop: "#1E1B4B",
  themeBgBottom: "#060918",
  propImage: "/assets/nano-banana/prop-star-slingshot.png",
  bgImage: "/assets/nano-banana/slingshot-star-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveSlingshotStarSkin(
  skin: Readonly<Record<string, string>>,
): SlingshotStarSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_SLINGSHOT_STAR_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_SLINGSHOT_STAR_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_SLINGSHOT_STAR_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_SLINGSHOT_STAR_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_SLINGSHOT_STAR_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_SLINGSHOT_STAR_SKIN.bgImage,
  };
}

export const slingshotStarManifest: GameEngineManifest = {
  engineId: parseEngineId("slingshot-star"),
  name: "星际弹弓炮",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "拖拽蓄力拉弓弹射能量球，物理击倒积木塔与星核满 60 分解锁抽奖",
  display: { badgeLabel: "弹弓物理" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#6366F1" },
    { key: "accentColor", label: "极光青", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E1B4B" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#060918" },
    {
      key: "propImage",
      label: "弹弓道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-star-slingshot.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/slingshot-star-stage-bg.jpg",
    },
  ],
};
