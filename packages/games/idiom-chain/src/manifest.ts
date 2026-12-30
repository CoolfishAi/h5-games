import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const idiomChainEngineParamsSchema = z
  .object({
    correctPoints: z.number().int().min(10).max(40).optional(),
    wrongPenalty: z.number().int().min(0).max(20).optional(),
  })
  .strict();

export const engineParamsSchema = idiomChainEngineParamsSchema;

export type IdiomChainEngineParams = z.infer<typeof idiomChainEngineParamsSchema>;

export interface IdiomChainSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly tileBg: string;
  readonly inkColor: string;
  readonly badgeImage: string;
}

export const DEFAULT_IDIOM_CHAIN_SKIN: IdiomChainSkinConfig = {
  themePrimary: "#B91C1C",
  accentColor: "#F59E0B",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1C1917",
  bgImage: "",
  tileBg: "#FEF3C7",
  inkColor: "#1E293B",
  badgeImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof IdiomChainSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_IDIOM_CHAIN_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof IdiomChainSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_IDIOM_CHAIN_SKIN[key];
}

export function resolveIdiomChainSkin(
  skin: Readonly<Record<string, string>>,
): IdiomChainSkinConfig {
  return {
    themePrimary: pickStr(skin, "themePrimary"),
    accentColor: pickStr(skin, "accentColor"),
    themeBgTop: pickStr(skin, "themeBgTop"),
    themeBgBottom: pickStr(skin, "themeBgBottom"),
    bgImage: pickOptImg(skin, "bgImage"),
    tileBg: pickStr(skin, "tileBg"),
    inkColor: pickStr(skin, "inkColor"),
    badgeImage: pickOptImg(skin, "badgeImage"),
  };
}

export const idiomChainManifest: GameEngineManifest = {
  engineId: parseEngineId("idiom-chain"),
  name: "国潮成语填字",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 960,
  skinSlots: [
    {
      key: "themePrimary",
      label: "朱红主色调",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.themePrimary,
    },
    {
      key: "accentColor",
      label: "鎏金高光色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.accentColor,
    },
    {
      key: "themeBgTop",
      label: "渐变背景顶色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.themeBgTop,
    },
    {
      key: "themeBgBottom",
      label: "渐变背景底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.themeBgBottom,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.bgImage,
    },
    {
      key: "tileBg",
      label: "青瓷字块底色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.tileBg,
    },
    {
      key: "inkColor",
      label: "书法墨色",
      type: "color",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.inkColor,
    },
    {
      key: "badgeImage",
      label: "吉祥印章徽章图",
      type: "image",
      required: false,
      defaultValue: DEFAULT_IDIOM_CHAIN_SKIN.badgeImage,
    },
  ],
};
