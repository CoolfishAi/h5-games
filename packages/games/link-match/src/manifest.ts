import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const linkMatchEngineParamsSchema = z
  .object({
    matchPoints: z.number().int().min(10).max(40).optional(),
    clearBonus: z.number().int().min(30).max(120).optional(),
  })
  .strict();

export const engineParamsSchema = linkMatchEngineParamsSchema;

export type LinkMatchEngineParams = z.infer<typeof linkMatchEngineParamsSchema>;

export interface LinkMatchSkin {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
  readonly boardBg: string;
  readonly lineColor: string;
  readonly tile1Image: string;
  readonly tile2Image: string;
  readonly tile3Image: string;
  readonly tile4Image: string;
  readonly tile5Image: string;
  readonly tile6Image: string;
}

export const DEFAULT_LINK_MATCH_SKIN: LinkMatchSkin = {
  themePrimary: "#0D9488",
  accentColor: "#F472B6",
  themeBgTop: "#0F766E",
  themeBgBottom: "#134E4A",
  bgImage: "",
  boardBg: "#FFF7ED",
  lineColor: "#F43F5E",
  tile1Image: "",
  tile2Image: "",
  tile3Image: "",
  tile4Image: "",
  tile5Image: "",
  tile6Image: "",
};

function pickStr(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const raw = skin[key];
  return typeof raw === "string" && raw.trim().length > 0
    ? raw.trim()
    : fallback;
}

function pickOptImg(skin: Readonly<Record<string, string>>, key: string): string {
  return key in skin ? (skin[key]?.trim() ?? "") : "";
}

export function resolveLinkMatchSkin(
  overrides: Readonly<Record<string, string>> | undefined,
): LinkMatchSkin {
  const s = overrides ?? {};
  return {
    themePrimary: pickStr(s, "themePrimary", DEFAULT_LINK_MATCH_SKIN.themePrimary),
    accentColor: pickStr(s, "accentColor", DEFAULT_LINK_MATCH_SKIN.accentColor),
    themeBgTop: pickStr(s, "themeBgTop", DEFAULT_LINK_MATCH_SKIN.themeBgTop),
    themeBgBottom: pickStr(
      s,
      "themeBgBottom",
      DEFAULT_LINK_MATCH_SKIN.themeBgBottom,
    ),
    bgImage: pickOptImg(s, "bgImage"),
    boardBg: pickStr(s, "boardBg", DEFAULT_LINK_MATCH_SKIN.boardBg),
    lineColor: pickStr(s, "lineColor", DEFAULT_LINK_MATCH_SKIN.lineColor),
    tile1Image: pickOptImg(s, "tile1Image"),
    tile2Image: pickOptImg(s, "tile2Image"),
    tile3Image: pickOptImg(s, "tile3Image"),
    tile4Image: pickOptImg(s, "tile4Image"),
    tile5Image: pickOptImg(s, "tile5Image"),
    tile6Image: pickOptImg(s, "tile6Image"),
  };
}

export const linkMatchManifest: GameEngineManifest = {
  engineId: parseEngineId("link-match"),
  name: "萌宠连连看",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 750,
  logicalHeight: 1000,
  description: "经典 6×6 萌宠连连看，两折以内连线快消、死局自动洗牌赢好礼",
  skinSlots: [
    { key: "themePrimary", label: "主题主色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.themePrimary, required: false },
    { key: "accentColor", label: "高亮强调色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.accentColor, required: false },
    { key: "themeBgTop", label: "背景渐变顶色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.themeBgTop, required: false },
    { key: "themeBgBottom", label: "背景渐变底色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.themeBgBottom, required: false },
    { key: "bgImage", label: "舞台背景图", type: "image", defaultValue: "", required: false },
    { key: "boardBg", label: "棋盘底色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.boardBg, required: false },
    { key: "lineColor", label: "连线高亮色", type: "color", defaultValue: DEFAULT_LINK_MATCH_SKIN.lineColor, required: false },
    { key: "tile1Image", label: "萌宠图块 1", type: "image", defaultValue: "", required: false },
    { key: "tile2Image", label: "萌宠图块 2", type: "image", defaultValue: "", required: false },
    { key: "tile3Image", label: "萌宠图块 3", type: "image", defaultValue: "", required: false },
    { key: "tile4Image", label: "萌宠图块 4", type: "image", defaultValue: "", required: false },
    { key: "tile5Image", label: "萌宠图块 5", type: "image", defaultValue: "", required: false },
    { key: "tile6Image", label: "萌宠图块 6", type: "image", defaultValue: "", required: false },
  ],
};
