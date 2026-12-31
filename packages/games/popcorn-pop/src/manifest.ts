import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const popcornPopEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = popcornPopEngineParamsSchema;
export type PopcornPopEngineParams = z.infer<typeof popcornPopEngineParamsSchema>;

export interface PopcornPopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly boxImage: string;
  readonly bgImage: string;
}

export const DEFAULT_POPCORN_POP_SKIN: PopcornPopSkinConfig = {
  themePrimary: "#F59E0B",
  accentColor: "#FDE047",
  themeBgTop: "#7C2D12",
  themeBgBottom: "#1F080A",
  boxImage: "/assets/nano-banana/prop-popcorn-box.png",
  bgImage: "/assets/nano-banana/popcorn-pop-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolvePopcornPopSkin(
  skin: Readonly<Record<string, string>>,
): PopcornPopSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_POPCORN_POP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_POPCORN_POP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_POPCORN_POP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_POPCORN_POP_SKIN.themeBgBottom),
    boxImage:
      skin["boxImage"] !== undefined
        ? skin["boxImage"].trim()
        : DEFAULT_POPCORN_POP_SKIN.boxImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_POPCORN_POP_SKIN.bgImage,
  };
}

export const popcornPopManifest: GameEngineManifest = {
  engineId: parseEngineId("popcorn-pop"),
  name: "影院爆米花狂欢",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "轻触凌空弹出的焦糖爆米花连击爆裂，满 60 分抽奖",
  display: { badgeLabel: "爆米花60fps" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#F59E0B" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#7C2D12" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#1F080A" },
    {
      key: "boxImage",
      label: "爆米花桶图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-popcorn-box.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/popcorn-pop-stage-bg.jpg",
    },
  ],
};
