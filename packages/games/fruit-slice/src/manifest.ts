import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const fruitSliceEngineParamsSchema = z
  .object({
    fruitPoints: z.number().int().min(5).max(30).optional(),
    bonusPoints: z.number().int().min(15).max(50).optional(),
    bombPenalty: z.number().int().min(5).max(35).optional(),
    spawnIntervalMs: z.number().int().min(350).max(1200).optional(),
  })
  .strict();

export const engineParamsSchema = fruitSliceEngineParamsSchema;

export type FruitSliceEngineParams = z.infer<
  typeof fruitSliceEngineParamsSchema
>;

export interface FruitSliceSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly fruitImage: string;
  readonly bonusFruitImage: string;
  readonly bombImage: string;
  readonly bladeColor: string;
}

export const DEFAULT_FRUIT_SLICE_SKIN: FruitSliceSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FACC15",
  themeBgTop: "#92400E",
  themeBgBottom: "#451A03",
  bgImage: "",
  fruitImage: "",
  bonusFruitImage: "",
  bombImage: "",
  bladeColor: "#38BDF8",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof FruitSliceSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_FRUIT_SLICE_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof FruitSliceSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_FRUIT_SLICE_SKIN[key];
}

export function resolveFruitSliceSkin(
  skin: Readonly<Record<string, string>> | undefined,
): FruitSliceSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    fruitImage: pickOptImg(s, "fruitImage"),
    bonusFruitImage: pickOptImg(s, "bonusFruitImage"),
    bombImage: pickOptImg(s, "bombImage"),
    bladeColor: pickStr(s, "bladeColor"),
  };
}

export const fruitSliceManifest: GameEngineManifest = {
  engineId: parseEngineId("fruit-slice"),
  name: "疯狂切水果",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 滑动刀光切水果，一刀多连切赢暴击高分，避开危险炸弹",
  skinSlots: [
    {
      key: "themePrimary",
      label: "果汁主色",
      type: "color",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "连击高光色",
      type: "color",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.bgImage,
      required: false,
    },
    {
      key: "fruitImage",
      label: "西瓜水果图",
      type: "image",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.fruitImage,
      required: false,
    },
    {
      key: "bonusFruitImage",
      label: "金菠萝加分图",
      type: "image",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.bonusFruitImage,
      required: false,
    },
    {
      key: "bombImage",
      label: "危险炸弹图",
      type: "image",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.bombImage,
      required: false,
    },
    {
      key: "bladeColor",
      label: "刀光尾迹色",
      type: "color",
      defaultValue: DEFAULT_FRUIT_SLICE_SKIN.bladeColor,
      required: false,
    },
  ],
};
