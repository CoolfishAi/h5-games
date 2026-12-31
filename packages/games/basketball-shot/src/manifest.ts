import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const basketballShotEngineParamsSchema = z
  .object({
    swishPoints: z.number().int().min(10).max(40).optional(),
    bankPoints: z.number().int().min(5).max(30).optional(),
    hoopMoveSpeed: z.number().int().min(40).max(240).optional(),
  })
  .strict();

export const engineParamsSchema = basketballShotEngineParamsSchema;

export type BasketballShotEngineParams = z.infer<
  typeof basketballShotEngineParamsSchema
>;

export interface BasketballShotSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly ballImage: string;
  readonly hoopAccent: string;
}

export const DEFAULT_BASKETBALL_SHOT_SKIN: BasketballShotSkinConfig = {
  themePrimary: "#EA580C",
  accentColor: "#FACC15",
  themeBgTop: "#581C87",
  themeBgBottom: "#1E1B4B",
  bgImage: "",
  ballImage: "",
  hoopAccent: "#F43F5E",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof BasketballShotSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_BASKETBALL_SHOT_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof BasketballShotSkinConfig,
): string {
  return key in skin
    ? (skin[key]?.trim() ?? "")
    : DEFAULT_BASKETBALL_SHOT_SKIN[key];
}

export function resolveBasketballShotSkin(
  skin: Readonly<Record<string, string>> | undefined,
): BasketballShotSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    ballImage: pickOptImg(s, "ballImage"),
    hoopAccent: pickStr(s, "hoopAccent"),
  };
}

export const basketballShotManifest: GameEngineManifest = {
  engineId: parseEngineId("basketball-shot"),
  name: "街头灌篮王",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 霓虹街头投篮大赛，上滑抛物线空心入网连击赢大奖",
  skinSlots: [
    {
      key: "themePrimary",
      label: "球场主色",
      type: "color",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "火光高光色",
      type: "color",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.bgImage,
      required: false,
    },
    {
      key: "ballImage",
      label: "篮球纹理图",
      type: "image",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.ballImage,
      required: false,
    },
    {
      key: "hoopAccent",
      label: "篮筐霓虹色",
      type: "color",
      defaultValue: DEFAULT_BASKETBALL_SHOT_SKIN.hoopAccent,
      required: false,
    },
  ],
};
