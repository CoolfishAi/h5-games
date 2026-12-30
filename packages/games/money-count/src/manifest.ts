import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const moneyCountEngineParamsSchema = z
  .object({
    pointsPerNote: z.number().int().min(5).max(20).optional(),
    minSwipePx: z.number().int().min(18).max(60).optional(),
  })
  .strict();

export const engineParamsSchema = moneyCountEngineParamsSchema;

export type MoneyCountEngineParams = z.infer<
  typeof moneyCountEngineParamsSchema
>;

export interface MoneyCountSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly banknoteImage: string;
  readonly billLabel: string;
}

export const DEFAULT_MONEY_COUNT_SKIN: MoneyCountSkinConfig = {
  themePrimary: "#DC2626",
  accentColor: "#F59E0B",
  themeBgTop: "#FEF3C7",
  themeBgBottom: "#991B1B",
  bgImage: "",
  banknoteImage: "",
  billLabel: "壹佰圆",
};

export const moneyCountManifest: GameEngineManifest = {
  engineId: parseEngineId("money-count"),
  name: "手速数钱",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 15 秒手速数钱冲刺，上滑点击极速数钞赢大奖",
  skinSlots: [
    {
      key: "themePrimary",
      label: "喜庆主色",
      type: "color",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "流金高光色",
      type: "color",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.bgImage,
      required: false,
    },
    {
      key: "banknoteImage",
      label: "钞票贴图",
      type: "image",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.banknoteImage,
      required: false,
    },
    {
      key: "billLabel",
      label: "兜底面额文案",
      type: "text",
      defaultValue: DEFAULT_MONEY_COUNT_SKIN.billLabel,
      required: false,
    },
  ],
};

export function resolveMoneyCountSkin(
  skin: Readonly<Record<string, string>> | undefined,
): MoneyCountSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: s["themePrimary"]?.trim() || DEFAULT_MONEY_COUNT_SKIN.themePrimary,
    accentColor: s["accentColor"]?.trim() || DEFAULT_MONEY_COUNT_SKIN.accentColor,
    themeBgTop: s["themeBgTop"]?.trim() || DEFAULT_MONEY_COUNT_SKIN.themeBgTop,
    themeBgBottom: s["themeBgBottom"]?.trim() || DEFAULT_MONEY_COUNT_SKIN.themeBgBottom,
    bgImage: s["bgImage"]?.trim() ?? DEFAULT_MONEY_COUNT_SKIN.bgImage,
    banknoteImage: s["banknoteImage"]?.trim() ?? DEFAULT_MONEY_COUNT_SKIN.banknoteImage,
    billLabel: s["billLabel"]?.trim() || DEFAULT_MONEY_COUNT_SKIN.billLabel,
  };
}
