import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const jumpHopEngineParamsSchema = z
  .object({
    landPoints: z.number().int().min(5).max(30).optional(),
    centerPoints: z.number().int().min(15).max(50).optional(),
    chargeSpeed: z.number().int().min(200).max(700).optional(),
  })
  .strict();

export const engineParamsSchema = jumpHopEngineParamsSchema;

export type JumpHopEngineParams = z.infer<typeof jumpHopEngineParamsSchema>;

export interface JumpHopSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly mascotImage: string;
  readonly platformAccent: string;
}

export const DEFAULT_JUMP_HOP_SKIN: JumpHopSkinConfig = {
  themePrimary: "#0EA5E9",
  accentColor: "#FACC15",
  themeBgTop: "#7DD3FC",
  themeBgBottom: "#FDE68A",
  bgImage: "",
  mascotImage: "",
  platformAccent: "#F472B6",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof JumpHopSkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_JUMP_HOP_SKIN[key];
}

function pickOptImg(
  skin: Readonly<Record<string, string>>,
  key: keyof JumpHopSkinConfig,
): string {
  return key in skin ? (skin[key]?.trim() ?? "") : DEFAULT_JUMP_HOP_SKIN[key];
}

export function resolveJumpHopSkin(
  skin: Readonly<Record<string, string>> | undefined,
): JumpHopSkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: pickOptImg(s, "bgImage"),
    mascotImage: pickOptImg(s, "mascotImage"),
    platformAccent: pickStr(s, "platformAccent"),
  };
}

export const jumpHopManifest: GameEngineManifest = {
  engineId: parseEngineId("jump-hop"),
  name: "疯狂跳一跳",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 60fps 按压蓄力云端跳一跳，精准落心触发翻倍连击赢大礼",
  skinSlots: [
    {
      key: "themePrimary",
      label: "云端主色",
      type: "color",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "靶心高光色",
      type: "color",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.bgImage,
      required: false,
    },
    {
      key: "mascotImage",
      label: "跳跃萌宠图",
      type: "image",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.mascotImage,
      required: false,
    },
    {
      key: "platformAccent",
      label: "彩礼台阶色",
      type: "color",
      defaultValue: DEFAULT_JUMP_HOP_SKIN.platformAccent,
      required: false,
    },
  ],
};
