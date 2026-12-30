import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const goldMinerEngineParamsSchema = z
  .object({
    goldPoints: z.number().int().min(10).max(40).optional(),
    diamondPoints: z.number().int().min(25).max(70).optional(),
    hazardPenalty: z.number().int().min(5).max(30).optional(),
    swingSpeed: z.number().min(1).max(3).optional(),
  })
  .strict();

export const engineParamsSchema = goldMinerEngineParamsSchema;

export type GoldMinerEngineParams = z.infer<typeof goldMinerEngineParamsSchema>;

export interface GoldMinerSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly hookImage: string;
  readonly goldImage: string;
  readonly diamondImage: string;
  readonly hazardImage: string;
}

export const DEFAULT_GOLD_MINER_SKIN: GoldMinerSkinConfig = {
  themePrimary: "#D97706",
  accentColor: "#FDE047",
  themeBgTop: "#451A03",
  themeBgBottom: "#1C1917",
  bgImage: "",
  hookImage: "",
  goldImage: "",
  diamondImage: "",
  hazardImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof GoldMinerSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_GOLD_MINER_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof GoldMinerSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_GOLD_MINER_SKIN[key];
}

export function resolveGoldMinerSkin(
  skin: Readonly<Record<string, string>> | undefined,
): GoldMinerSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    hookImage: pickOptImg(s, "hookImage"),
    goldImage: pickOptImg(s, "goldImage"),
    diamondImage: pickOptImg(s, "diamondImage"),
    hazardImage: pickOptImg(s, "hazardImage"),
  };
}

export const goldMinerManifest: GameEngineManifest = {
  engineId: parseEngineId("gold-miner"),
  name: "黄金矿工淘金",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典矿坑摆钩淘金，精准抓取金块与蓝钻，避开 TNT 炸药赢高分",
  skinSlots: [
    {
      key: "themePrimary",
      label: "矿坑琥珀主色",
      type: "color",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "金块高光色",
      type: "color",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.bgImage,
      required: false,
    },
    {
      key: "hookImage",
      label: "矿工抓钩图",
      type: "image",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.hookImage,
      required: false,
    },
    {
      key: "goldImage",
      label: "金块贴图",
      type: "image",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.goldImage,
      required: false,
    },
    {
      key: "diamondImage",
      label: "蓝钻贴图",
      type: "image",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.diamondImage,
      required: false,
    },
    {
      key: "hazardImage",
      label: "TNT炸药贴图",
      type: "image",
      defaultValue: DEFAULT_GOLD_MINER_SKIN.hazardImage,
      required: false,
    },
  ],
};
