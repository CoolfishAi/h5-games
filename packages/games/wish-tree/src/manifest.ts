import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const wishTreeEngineParamsSchema = z
  .object({
    unfurlDurationMs: z.number().int().min(800).max(2600).optional(),
  })
  .strict();

export const engineParamsSchema = wishTreeEngineParamsSchema;

export type WishTreeEngineParams = z.infer<typeof wishTreeEngineParamsSchema>;

export interface WishTreeSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly ribbonImage: string;
  readonly petalColor: string;
}

export const DEFAULT_WISH_TREE_SKIN: WishTreeSkinConfig = {
  themePrimary: "#DB2777",
  accentColor: "#FACC15",
  themeBgTop: "#831843",
  themeBgBottom: "#2E091A",
  bgImage: "",
  centerButtonText: "摇落祈福签",
  ribbonImage: "",
  petalColor: "#F9A8D4",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof WishTreeSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_WISH_TREE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof WishTreeSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_WISH_TREE_SKIN[key];
}

export function resolveWishTreeSkin(
  skin: Readonly<Record<string, string>> | undefined,
): WishTreeSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    ribbonImage: pickOptImg(s, "ribbonImage"),
    petalColor: pickStr(s, "petalColor"),
  };
}

export const wishTreeManifest: GameEngineManifest = {
  engineId: parseEngineId("wish-tree"),
  name: "祈福许愿树",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "盛开樱花祈福树悬挂 8 条摇曳红金丝带，轻摇坠落花瓣展开金色祈福签",
  skinSlots: [
    {
      key: "themePrimary",
      label: "祈福主色",
      type: "color",
      defaultValue: DEFAULT_WISH_TREE_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "金签高光色",
      type: "color",
      defaultValue: DEFAULT_WISH_TREE_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_WISH_TREE_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_WISH_TREE_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_WISH_TREE_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "祈福主按钮文案",
      type: "text",
      defaultValue: DEFAULT_WISH_TREE_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "ribbonImage",
      label: "祈福丝带图",
      type: "image",
      defaultValue: DEFAULT_WISH_TREE_SKIN.ribbonImage,
      required: false,
    },
    {
      key: "petalColor",
      label: "樱花花瓣色",
      type: "color",
      defaultValue: DEFAULT_WISH_TREE_SKIN.petalColor,
      required: false,
    },
  ],
};
