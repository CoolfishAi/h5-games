import {
  GameEngineManifestSchema,
  type GameEngineManifest,
} from "@h5-games/contract";

export interface QuizSkinConfig {
  readonly themePrimary: string;
  readonly themeSecondary: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly cardBg: string;
  readonly badgeText: string;
  readonly bgImage: string;
}

export const DEFAULT_QUIZ_SKIN: QuizSkinConfig = {
  themePrimary: "#E63946",
  themeSecondary: "#FFD166",
  themeBgTop: "#7F1D1D",
  themeBgBottom: "#1F0A0A",
  cardBg: "#FFFBF0",
  badgeText: "限时百科挑战",
  bgImage: "",
};

export const quizStandardManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "quiz-standard",
    name: "常规答题挑战",
    version: "1.0.0",
    description: "常规答题挑战（移动端 DOM 知识闯关计分引擎，支持连对加成与实时换皮）",
    mode: "score",
    logicalWidth: 750,
    logicalHeight: 1120,
    skinSlots: [
      {
        key: "themePrimary",
        label: "主题强调色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.themePrimary,
        description: "题号徽章、进度条与重点交互主色",
      },
      {
        key: "themeSecondary",
        label: "点缀高亮色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.themeSecondary,
        description: "连对标识、装饰描边与高亮辅助色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.themeBgTop,
        description: "答题舞台顶部渐变背景色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.themeBgBottom,
        description: "答题舞台底部渐变背景色",
      },
      {
        key: "cardBg",
        label: "题卡底色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.cardBg,
        description: "题目与选项卡片表面背景色",
      },
      {
        key: "badgeText",
        label: "顶部徽章文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.badgeText,
        description: "答题舞台顶部展示的主题标签文字",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_QUIZ_SKIN.bgImage,
        description: "可选 9:16 沉浸式活动舞台背景图 URL",
      },
    ],
  });

function pickNonEmpty(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveQuizSkin(
  skin: Readonly<Record<string, string>>,
): QuizSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      pickNonEmpty(skin, "primaryColor", DEFAULT_QUIZ_SKIN.themePrimary),
    ),
    themeSecondary: pickNonEmpty(
      skin,
      "themeSecondary",
      pickNonEmpty(skin, "accentColor", DEFAULT_QUIZ_SKIN.themeSecondary),
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_QUIZ_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_QUIZ_SKIN.themeBgBottom,
    ),
    cardBg: pickNonEmpty(skin, "cardBg", DEFAULT_QUIZ_SKIN.cardBg),
    badgeText: pickNonEmpty(skin, "badgeText", DEFAULT_QUIZ_SKIN.badgeText),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_QUIZ_SKIN.bgImage),
  };
}
