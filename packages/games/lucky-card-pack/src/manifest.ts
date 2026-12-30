import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const luckyCardPackEngineParamsSchema = z
  .object({
    ripDurationMs: z.number().int().min(800).max(2600).optional(),
  })
  .strict();

export const engineParamsSchema = luckyCardPackEngineParamsSchema;

export type LuckyCardPackEngineParams = z.infer<
  typeof luckyCardPackEngineParamsSchema
>;

export interface LuckyCardPackSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly centerButtonText: string;
  readonly packImage: string;
  readonly foilAccent: string;
}

export const DEFAULT_LUCKY_CARD_PACK_SKIN: LuckyCardPackSkinConfig = {
  themePrimary: "#0284C7",
  accentColor: "#FACC15",
  themeBgTop: "#0C4A6E",
  themeBgBottom: "#081B33",
  bgImage: "",
  centerButtonText: "撕开星耀卡包",
  packImage: "",
  foilAccent: "#38BDF8",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof LuckyCardPackSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_LUCKY_CARD_PACK_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof LuckyCardPackSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_LUCKY_CARD_PACK_SKIN[key];
}

export function resolveLuckyCardPackSkin(
  skin: Readonly<Record<string, string>> | undefined,
): LuckyCardPackSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    centerButtonText: pickStr(s, "centerButtonText"),
    packImage: pickOptImg(s, "packImage"),
    foilAccent: pickStr(s, "foilAccent"),
  };
}

export const luckyCardPackManifest: GameEngineManifest = {
  engineId: parseEngineId("lucky-card-pack"),
  name: "拆星耀卡包",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "全息镭射卡包横向撕开顶封，滑出 SSR/SR/R 闪卡揭晓服务端好礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "卡包主色",
      type: "color",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "星辉高光色",
      type: "color",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.bgImage,
      required: false,
    },
    {
      key: "centerButtonText",
      label: "拆包主按钮文案",
      type: "text",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.centerButtonText,
      required: false,
    },
    {
      key: "packImage",
      label: "全息卡包图",
      type: "image",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.packImage,
      required: false,
    },
    {
      key: "foilAccent",
      label: "镭射高光色",
      type: "color",
      defaultValue: DEFAULT_LUCKY_CARD_PACK_SKIN.foilAccent,
      required: false,
    },
  ],
};
