import { parseEngineId, z, type GameEngineManifest } from "@h5-games/contract";

export const flagQuizEngineParamsSchema = z.object({}).strict();
export const engineParamsSchema = flagQuizEngineParamsSchema;
export type FlagQuizEngineParams = z.infer<typeof flagQuizEngineParamsSchema>;

export interface FlagQuizSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly bgImage: string;
}

export const DEFAULT_FLAG_QUIZ_SKIN: FlagQuizSkinConfig = {
  themePrimary: "#2563EB",
  accentColor: "#FACC15",
  themeBgTop: "#1E3A8A",
  themeBgBottom: "#0B1120",
  bgImage: "/assets/nano-banana/flag-quiz-stage-bg.jpg",
};

function pick(skin: Readonly<Record<string, string>>, key: string, fb: string): string {
  const v = skin[key]?.trim();
  return v && v.length > 0 ? v : fb;
}

export function resolveFlagQuizSkin(skin: Readonly<Record<string, string>>): FlagQuizSkinConfig {
  return {
    themePrimary: pick(skin, "themePrimary", DEFAULT_FLAG_QUIZ_SKIN.themePrimary),
    accentColor: pick(skin, "accentColor", DEFAULT_FLAG_QUIZ_SKIN.accentColor),
    themeBgTop: pick(skin, "themeBgTop", DEFAULT_FLAG_QUIZ_SKIN.themeBgTop),
    themeBgBottom: pick(skin, "themeBgBottom", DEFAULT_FLAG_QUIZ_SKIN.themeBgBottom),
    bgImage: skin["bgImage"] !== undefined ? skin["bgImage"]!.trim() : DEFAULT_FLAG_QUIZ_SKIN.bgImage,
  };
}

export const flagQuizManifest: GameEngineManifest = {
  engineId: parseEngineId("flag-quiz"),
  name: "世界地标猜猜",
  version: "1.0.0",
  mode: "score",
  logicalWidth: 390,
  logicalHeight: 520,
  description: "根据城市线索选出正确国家/地标，满 60 分解锁抽奖",
  display: { badgeLabel: "环球竞答" },
  skinSlots: [
    { key: "themePrimary", label: "主色调", type: "color", required: true, defaultValue: "#2563EB" },
    { key: "accentColor", label: "强调金", type: "color", required: true, defaultValue: "#FACC15" },
    { key: "themeBgTop", label: "顶部背景色", type: "color", required: true, defaultValue: "#1E3A8A" },
    { key: "themeBgBottom", label: "底部背景色", type: "color", required: true, defaultValue: "#0B1120" },
    { key: "bgImage", label: "背景图", type: "image", required: false, defaultValue: "/assets/nano-banana/flag-quiz-stage-bg.jpg" },
  ],
};
