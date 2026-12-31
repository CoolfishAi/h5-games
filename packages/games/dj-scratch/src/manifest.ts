import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const djScratchEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = djScratchEngineParamsSchema;
export type DjScratchEngineParams = z.infer<typeof djScratchEngineParamsSchema>;

export interface DjScratchSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly deckImage: string;
  readonly bgImage: string;
}

export const DEFAULT_DJ_SCRATCH_SKIN: DjScratchSkinConfig = {
  themePrimary: "#A855F7",
  accentColor: "#22D3EE",
  themeBgTop: "#3B0764",
  themeBgBottom: "#09061E",
  deckImage: "/assets/nano-banana/prop-dj-turntable.png",
  bgImage: "/assets/nano-banana/dj-scratch-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveDjScratchSkin(
  skin: Readonly<Record<string, string>>,
): DjScratchSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_DJ_SCRATCH_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_DJ_SCRATCH_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_DJ_SCRATCH_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_DJ_SCRATCH_SKIN.themeBgBottom),
    deckImage:
      skin["deckImage"] !== undefined
        ? skin["deckImage"].trim()
        : DEFAULT_DJ_SCRATCH_SKIN.deckImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_DJ_SCRATCH_SKIN.bgImage,
  };
}

export const djScratchManifest: GameEngineManifest = {
  engineId: parseEngineId("dj-scratch"),
  name: "霓虹电音打碟师",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "音符落入激光判定线精准点击三轨打碟，满 60 分抽奖",
  display: { badgeLabel: "电音打碟" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#A855F7" },
    { key: "accentColor", label: "激光青", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#09061E" },
    {
      key: "deckImage",
      label: "唱盘道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-dj-turntable.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/dj-scratch-stage-bg.jpg",
    },
  ],
};
