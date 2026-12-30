import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const merge2048EngineParamsSchema = z
  .object({
    targetTile: z.number().int().min(64).max(2048).optional(),
  })
  .strict();

export const engineParamsSchema = merge2048EngineParamsSchema;

export type Merge2048EngineParams = z.infer<typeof merge2048EngineParamsSchema>;

export interface Merge2048SkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly tileAccent: string;
}

export const DEFAULT_MERGE_2048_SKIN: Merge2048SkinConfig = {
  themePrimary: "#0284C7",
  accentColor: "#F59E0B",
  themeBgTop: "#BAE6FD",
  themeBgBottom: "#FDE68A",
  bgImage: "",
  boardBg: "#FEF3C7",
  tileAccent: "#F97316",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: keyof Merge2048SkinConfig,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_MERGE_2048_SKIN[key];
}

export function resolveMerge2048Skin(
  skin: Readonly<Record<string, string>> | undefined,
): Merge2048SkinConfig {
  const s = skin ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary"),
    accentColor: pickStr(s, "accentColor"),
    themeBgTop: pickStr(s, "themeBgTop"),
    themeBgBottom: pickStr(s, "themeBgBottom"),
    bgImage: "bgImage" in s ? (s["bgImage"]?.trim() ?? "") : "",
    boardBg: pickStr(s, "boardBg"),
    tileAccent: pickStr(s, "tileAccent"),
  };
}

export const merge2048Manifest: GameEngineManifest = {
  engineId: parseEngineId("merge-2048"),
  name: "2048 合成挑战",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 4×4 数字滑动合成挑战，冲刺目标方块赢里程碑加分与抽奖",
  skinSlots: [
    {
      key: "themePrimary",
      label: "天空主色调",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.themePrimary,
      required: false,
    },
    {
      key: "accentColor",
      label: "皇冠高光色",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.accentColor,
      required: false,
    },
    {
      key: "themeBgTop",
      label: "背景渐变顶色",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.themeBgTop,
      required: false,
    },
    {
      key: "themeBgBottom",
      label: "背景渐变底色",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.themeBgBottom,
      required: false,
    },
    {
      key: "bgImage",
      label: "舞台背景图",
      type: "image",
      defaultValue: DEFAULT_MERGE_2048_SKIN.bgImage,
      required: false,
    },
    {
      key: "boardBg",
      label: "棋盘底盘色",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.boardBg,
      required: false,
    },
    {
      key: "tileAccent",
      label: "高阶方块强调色",
      type: "color",
      defaultValue: DEFAULT_MERGE_2048_SKIN.tileAccent,
      required: false,
    },
  ],
};
