import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const trampolineFlipEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = trampolineFlipEngineParamsSchema;
export type TrampolineFlipEngineParams = z.infer<typeof trampolineFlipEngineParamsSchema>;

export interface TrampolineFlipSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_TRAMPOLINE_FLIP_SKIN: TrampolineFlipSkinConfig = {
  themePrimary: "#8B5CF6",
  accentColor: "#FACC15",
  themeBgTop: "#2E1065",
  themeBgBottom: "#09071A",
  propImage: "/assets/nano-banana/prop-trampoline-star.png",
  bgImage: "/assets/nano-banana/trampoline-flip-stage-bg.jpg",
};

function pick(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveTrampolineFlipSkin(
  skin: Readonly<Record<string, string>>,
): TrampolineFlipSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_TRAMPOLINE_FLIP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_TRAMPOLINE_FLIP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_TRAMPOLINE_FLIP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_TRAMPOLINE_FLIP_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_TRAMPOLINE_FLIP_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_TRAMPOLINE_FLIP_SKIN.bgImage,
  };
}

export const trampolineFlipManifest: GameEngineManifest = {
  engineId: parseEngineId("trampoline-flip"),
  name: "蹦床空翻王",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "腾空按住连续空翻收集悬浮星环，落地前松手稳落甜区满 55 分抽奖",
  display: { badgeLabel: "空翻60fps" },
  skinSlots: [
    { key: "themePrimary", label: "炫紫蹦床色", type: "color", required: true, defaultValue: "#8B5CF6" },
    { key: "accentColor", label: "星环流金色", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部星空紫", type: "color", required: true, defaultValue: "#2E1065" },
    { key: "themeBgBottom", label: "底部赛场夜色", type: "color", required: true, defaultValue: "#09071A" },
    {
      key: "propImage",
      label: "空翻星环图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-trampoline-star.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/trampoline-flip-stage-bg.jpg",
    },
  ],
};
