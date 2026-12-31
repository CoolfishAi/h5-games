import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const potteryWheelEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = potteryWheelEngineParamsSchema;
export type PotteryWheelEngineParams = z.infer<typeof potteryWheelEngineParamsSchema>;

export interface PotteryWheelSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_POTTERY_WHEEL_SKIN: PotteryWheelSkinConfig = {
  themePrimary: "#2563EB",
  accentColor: "#FDE68A",
  themeBgTop: "#1E3A5F",
  themeBgBottom: "#0B162C",
  propImage: "/assets/nano-banana/prop-porcelain-vase.png",
  bgImage: "/assets/nano-banana/pottery-wheel-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolvePotteryWheelSkin(
  skin: Readonly<Record<string, string>>,
): PotteryWheelSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_POTTERY_WHEEL_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_POTTERY_WHEEL_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_POTTERY_WHEEL_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_POTTERY_WHEEL_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_POTTERY_WHEEL_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_POTTERY_WHEEL_SKIN.bgImage,
  };
}

export const potteryWheelManifest: GameEngineManifest = {
  engineId: parseEngineId("pottery-wheel"),
  name: "国风陶艺拉坯",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "旋转拉坯台拖动塑形 7 层陶瓷泥坯贴合青花目标轮廓，精度满 82% 出窑满 55 分抽奖",
  display: { badgeLabel: "陶艺拉坯" },
  skinSlots: [
    { key: "themePrimary", label: "青花主色", type: "color", required: true, defaultValue: "#2563EB" },
    { key: "accentColor", label: "窑变描金", type: "color", required: true, defaultValue: "#FDE68A" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A5F" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B162C" },
    {
      key: "propImage",
      label: "青花瓷瓶道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-porcelain-vase.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/pottery-wheel-stage-bg.jpg",
    },
  ],
};
