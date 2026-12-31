import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const icecreamScoopEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = icecreamScoopEngineParamsSchema;
export type IcecreamScoopEngineParams = z.infer<typeof icecreamScoopEngineParamsSchema>;

export interface IcecreamScoopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly coneImage: string;
  readonly bgImage: string;
}

export const DEFAULT_ICECREAM_SCOOP_SKIN: IcecreamScoopSkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE047",
  themeBgTop: "#831843",
  themeBgBottom: "#280B24",
  coneImage: "/assets/nano-banana/prop-icecream-cone.png",
  bgImage: "/assets/nano-banana/icecream-scoop-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveIcecreamScoopSkin(
  skin: Readonly<Record<string, string>>,
): IcecreamScoopSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_ICECREAM_SCOOP_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_ICECREAM_SCOOP_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_ICECREAM_SCOOP_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_ICECREAM_SCOOP_SKIN.themeBgBottom),
    coneImage:
      skin["coneImage"] !== undefined
        ? skin["coneImage"].trim()
        : DEFAULT_ICECREAM_SCOOP_SKIN.coneImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"].trim()
        : DEFAULT_ICECREAM_SCOOP_SKIN.bgImage,
  };
}

export const icecreamScoopManifest: GameEngineManifest = {
  engineId: parseEngineId("icecream-scoop"),
  name: "甜筒冰淇淋堆堆乐",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 900,
  description: "滑动华夫甜筒接住马卡龙冰淇淋球，满 60 分解锁抽奖",
  display: { badgeLabel: "甜筒堆堆" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#EC4899" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FDE047" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#831843" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#280B24" },
    {
      key: "coneImage",
      label: "甜筒道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-icecream-cone.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/icecream-scoop-stage-bg.jpg",
    },
  ],
};
