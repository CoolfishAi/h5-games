import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const penaltyKickEngineParamsSchema = z
  .object({
    cornerPoints: z.number().int().min(20).max(45).optional(),
    goalPoints: z.number().int().min(10).max(35).optional(),
    keeperSpeed: z.number().int().min(80).max(280).optional(),
  })
  .strict();

export const engineParamsSchema = penaltyKickEngineParamsSchema;

export type PenaltyKickEngineParams = z.infer<
  typeof penaltyKickEngineParamsSchema
>;

export interface PenaltyKickSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly ballImage: string;
  readonly keeperImage: string;
  readonly goalAccent: string;
}

export const DEFAULT_PENALTY_KICK_SKIN: PenaltyKickSkinConfig = {
  themePrimary: "#16A34A",
  accentColor: "#FACC15",
  themeBgTop: "#0F5132",
  themeBgBottom: "#052E16",
  bgImage: "",
  ballImage: "",
  keeperImage: "",
  goalAccent: "#22C55E",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof PenaltyKickSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_PENALTY_KICK_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof PenaltyKickSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_PENALTY_KICK_SKIN[key];
}

export function resolvePenaltyKickSkin(
  skin: Readonly<Record<string, string>> | undefined,
): PenaltyKickSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    ballImage: pickOptImg(s, "ballImage"),
    keeperImage: pickOptImg(s, "keeperImage"),
    goalAccent: pickStr(s, "goalAccent"),
  };
}

export const penaltyKickManifest: GameEngineManifest = {
  engineId: parseEngineId("penalty-kick"),
  name: "绿茵点球大战",
  version: "1.0.0",
  mode: "score",
  tier: "heavy",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "夜场灯光绿茵点球挑战，瞄准死角踢出弧线球突破门将防线",
  skinSlots: [
    {
      key: "themePrimary",
      label: "球场主色",
      type: "color",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "得分高光色",
      type: "color",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.bgImage,
      required: false,
    },
    {
      key: "ballImage",
      label: "足球贴图",
      type: "image",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.ballImage,
      required: false,
    },
    {
      key: "keeperImage",
      label: "门将贴图",
      type: "image",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.keeperImage,
      required: false,
    },
    {
      key: "goalAccent",
      label: "球门描边色",
      type: "color",
      defaultValue: DEFAULT_PENALTY_KICK_SKIN.goalAccent,
      required: false,
    },
  ],
};
