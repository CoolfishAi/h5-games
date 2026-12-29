export type QuizOptionIndex = 0 | 1 | 2 | 3;
export type QuizOptionTuple = readonly [string, string, string, string];

export const QUIZ_OPTION_LABELS: QuizOptionTuple = ["A", "B", "C", "D"];

export interface QuizQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly options: QuizOptionTuple;
  readonly correctIndex: QuizOptionIndex;
  readonly explanation: string;
}

export const DEFAULT_POINTS_PER_CORRECT = 25;
export const DEFAULT_STREAK_BONUS = 5;
export const DEFAULT_FEEDBACK_DELAY_MS = 650;

export const DEFAULT_QUIZ_QUESTIONS: readonly [
  QuizQuestion,
  ...QuizQuestion[],
] = [
  {
    id: "q-1",
    prompt: "中国传统节日中，有“登高望远、插茱萸”习俗的是哪一个节日？",
    options: ["中秋节", "重阳节", "端午节", "元宵节"],
    correctIndex: 1,
    explanation: "农历九月初九重阳节素有登高、赏菊与佩插茱萸的传统习俗。",
  },
  {
    id: "q-2",
    prompt: "我国二十四节气中，标志春季正式开始的第一个节气是？",
    options: ["立春", "雨水", "惊蛰", "春分"],
    correctIndex: 0,
    explanation: "立春位列二十四节气之首，寓意万物复苏、春意启幕。",
  },
  {
    id: "q-3",
    prompt: "被誉为“文房四宝”的中国传统书写工具不包括以下哪一项？",
    options: ["毛笔", "宣纸", "砚台", "印章"],
    correctIndex: 3,
    explanation: "传统文房四宝指笔、墨、纸、砚，印章属于篆刻艺术用品。",
  },
  {
    id: "q-4",
    prompt: "太阳系八大行星中，体积最大的一颗行星是？",
    options: ["土星", "海王星", "木星", "天王星"],
    correctIndex: 2,
    explanation: "木星是太阳系中体积与质量均居首位的气态巨行星。",
  },
  {
    id: "q-5",
    prompt: "故宫博物院位于北京中轴线中心，它始建于中国历史上的哪个朝代？",
    options: ["唐朝", "宋朝", "元朝", "明朝"],
    correctIndex: 3,
    explanation: "北京故宫始建于明朝永乐四年（1406年），历时十四年建成。",
  },
];
