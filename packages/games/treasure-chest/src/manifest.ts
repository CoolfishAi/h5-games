import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const treasureChestEngineParamsSchema = z
  .object({
    openDurationMs: z.number().int().min(800).max(2600).optional(),
  })
  .strict();

export const engineParamsSchema = treasureChestEngineParamsSchema;

export type TreasureChestEngineParams = z.infer<
  typeof treasureChestEngineParamsSchema
>;

export interface TreasureChestSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly chestClosedImage: string;
  readonly chestOpenImage: string;
  readonly keyImage: string;
}

export const DEFAULT_TREASURE_CHEST_SKIN: TreasureChestSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FACC15",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#082F49",
  bgImage: "",
  centerButtonText: "开启秘境宝箱",
  chestClosedImage: "",
  chestOpenImage: "",
  keyImage: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof TreasureChestSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_TREASURE_CHEST_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof TreasureChestSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_TREASURE_CHEST_SKIN[key];
}

export function resolveTreasureChestSkin(
  skin: Readonly<Record<string, string>> | undefined,
): TreasureChestSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    chestClosedImage: pickOptImg(s, "chestClosedImage"),
    chestOpenImage: pickOptImg(s, "chestOpenImage"),
    keyImage: pickOptImg(s, "keyImage"),
  };
}

export const treasureChestManifest: GameEngineManifest = {
  engineId: parseEngineId("treasure-chest"),
  name: "深海开宝箱",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "红宝石、翡翠、蓝宝石三座深海宝箱闪耀微光，金钥启封绽放光柱领好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "深海主色",
      type: "color",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "金钥高光色",
      type: "color",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "开宝箱主按钮文案",
      type: "text",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "chestClosedImage",
      label: "关闭宝箱图",
      type: "image",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.chestClosedImage,
      required: false,
    },
    {
      key: "chestOpenImage",
      label: "开启宝箱图",
      type: "image",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.chestOpenImage,
      required: false,
    },
    {
      key: "keyImage",
      label: "黄金钥匙图",
      type: "image",
      defaultValue: DEFAULT_TREASURE_CHEST_SKIN.keyImage,
      required: false,
    },
  ],
};
