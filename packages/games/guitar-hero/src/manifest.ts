import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const guitarHeroEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = guitarHeroEngineParamsSchema;
export type GuitarHeroEngineParams = z.infer<typeof guitarHeroEngineParamsSchema>;

export interface GuitarHeroSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_GUITAR_HERO_SKIN: GuitarHeroSkinConfig = {
  themePrimary: "#A855F7",
  accentColor: "#22D3EE",
  themeBgTop: "#3B0764",
  themeBgBottom: "#0A051C",
  propImage: "/assets/nano-banana/prop-neon-guitar.png",
  bgImage: "/assets/nano-banana/guitar-hero-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveGuitarHeroSkin(
  skin: Readonly<Record<string, string>>,
): GuitarHeroSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_GUITAR_HERO_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_GUITAR_HERO_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_GUITAR_HERO_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_GUITAR_HERO_SKIN.themeBgBottom),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"].trim()
        : DEFAULT_GUITAR_HERO_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_GUITAR_HERO_SKIN.bgImage,
  };
}

export const guitarHeroManifest: GameEngineManifest = {
  engineId: parseEngineId("guitar-hero"),
  name: "霓虹吉他手",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "霓虹音符沿四弦下滑至品丝判定线，卡点拨弦叠狂潮连击满 60 分抽奖",
  display: { badgeLabel: "霓虹吉他" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#A855F7" },
    { key: "accentColor", label: "激光青", type: "color", required: true, defaultValue: "#22D3EE" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#3B0764" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0A051C" },
    {
      key: "propImage",
      label: "霓虹吉他道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-neon-guitar.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/guitar-hero-stage-bg.jpg",
    },
  ],
};
