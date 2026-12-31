import { describe, expect, it, vi } from "vitest";
import {
  GameEngineManifestSchema,
  parseActivityId,
  parseEngineId,
  parsePrizeId,
  type ActivitySnapshot,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_QUIZ_ENGINE_PARAMS,
  DEFAULT_QUIZ_QUESTIONS,
  DEFAULT_QUIZ_SKIN,
  QuizController,
  QuizEngineParamsSchema,
  QuizQuestionSchema,
  QuizSchemaError,
  createQuizRuntime,
  quizStandardManifest,
  resolveQuizEngineParams,
  resolveQuizRootClassName,
  resolveQuizSkin,
  type QuizAnswerPayload,
  type QuizFinishPayload,
  type QuizProgressPayload,
  type QuizQuestion,
  type QuizScorePayload,
} from "../src/index.js";

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

const CUSTOM_QUESTIONS: readonly [QuizQuestion, ...QuizQuestion[]] = [
  {
    id: "custom-1",
    prompt: "1 + 1 等于几？",
    options: ["1", "2", "3", "4"],
    correctIndex: 1,
    explanation: "基础加法：1 + 1 = 2。",
  },
  {
    id: "custom-2",
    prompt: "一年有多少个月？",
    options: ["10", "11", "12", "13"],
    correctIndex: 2,
    explanation: "公历一年共有 12 个月。",
  },
  {
    id: "custom-3",
    prompt: "水的化学式是？",
    options: ["H2O", "CO2", "O2", "NaCl"],
    correctIndex: 0,
    explanation: "水分子由两个氢原子和一个氧原子构成。",
  },
  {
    id: "custom-4",
    prompt: "中国的首都是？",
    options: ["上海", "广州", "深圳", "北京"],
    correctIndex: 3,
    explanation: "中华人民共和国的首都是北京。",
  },
];

describe("quiz-standard manifest and skin resolution", () => {
  it("validates manifest schema, dimensions, and hex defaults for all color slots", () => {
    const parsed = GameEngineManifestSchema.safeParse(quizStandardManifest);
    expect(parsed.success).toBe(true);
    expect(quizStandardManifest.engineId).toBe("quiz-standard");
    expect(quizStandardManifest.name).toBe("常规答题挑战");
    expect(quizStandardManifest.mode).toBe("score");
    expect(quizStandardManifest.logicalWidth).toBe(750);
    expect(quizStandardManifest.logicalHeight).toBe(1120);

    expect(quizStandardManifest.skinSlots.map((slot) => slot.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "cardBg",
      "badgeText",
      "bgImage",
    ]);

    const colorSlots = quizStandardManifest.skinSlots.filter(
      (slot) => slot.type === "color",
    );
    expect(colorSlots).toHaveLength(5);
    for (const slot of colorSlots) {
      expect(slot.defaultValue).toMatch(HEX_COLOR_PATTERN);
    }
  });

  it("resolves canonical overrides, ignores legacy aliases, and falls back to defaults cleanly", () => {
    const resolved = resolveQuizSkin({
      themePrimary: "#0284C7",
      accentColor: "#38BDF8",
      cardBg: "#F8FAFC",
      badgeText: "   ",
    });

    expect(resolved.themePrimary).toBe("#0284C7");
    expect(resolved.accentColor).toBe("#38BDF8");
    expect(resolved.cardBg).toBe("#F8FAFC");
    expect(resolved.themeBgTop).toBe(DEFAULT_QUIZ_SKIN.themeBgTop);
    expect(resolved.themeBgBottom).toBe(DEFAULT_QUIZ_SKIN.themeBgBottom);
    expect(resolved.badgeText).toBe(DEFAULT_QUIZ_SKIN.badgeText);

    const ignoringAliases = resolveQuizSkin({
      primaryColor: "#111111",
      themeSecondary: "#222222",
    });
    expect(ignoringAliases.themePrimary).toBe(DEFAULT_QUIZ_SKIN.themePrimary);
    expect(ignoringAliases.accentColor).toBe(DEFAULT_QUIZ_SKIN.accentColor);

    expect(
      resolveQuizRootClassName(
        resolveQuizSkin({ bgImage: "/assets/nano-banana/quiz-arena-bg.jpg" }),
      ),
    ).toBe("h5q-root h5q-root-transparent");
    expect(resolveQuizRootClassName(resolveQuizSkin({ bgImage: "" }))).toBe(
      "h5q-root",
    );
  });
});

describe("QuizQuestionSchema and QuizEngineParamsSchema", () => {
  it("falls back to the 5-question Chinese quiz bank and default scoring params", () => {
    const parsed = QuizEngineParamsSchema.parse({});
    expect(parsed.questions).toHaveLength(5);
    expect(parsed.questions).toEqual(DEFAULT_QUIZ_QUESTIONS);
    expect(parsed.pointsPerCorrect).toBe(25);
    expect(parsed.streakBonus).toBe(5);
    expect(parsed.feedbackDelayMs).toBe(650);

    for (const question of DEFAULT_QUIZ_QUESTIONS) {
      expect(QuizQuestionSchema.safeParse(question).success).toBe(true);
    }
  });

  it("parses custom questions and custom scoring parameters", () => {
    const parsed = QuizEngineParamsSchema.parse({
      questions: [
        {
          prompt: "  测试题目  ",
          options: ["甲", "乙", "丙", "丁"],
          correctIndex: 2,
        },
      ],
      pointsPerCorrect: 30,
      streakBonus: 10,
      feedbackDelayMs: 400,
    });

    expect(parsed.questions).toHaveLength(1);
    expect(parsed.questions[0]).toEqual({
      id: "q-1",
      prompt: "测试题目",
      options: ["甲", "乙", "丙", "丁"],
      correctIndex: 2,
      explanation: "",
    });
    expect(parsed.pointsPerCorrect).toBe(30);
    expect(parsed.streakBonus).toBe(10);
    expect(parsed.feedbackDelayMs).toBe(400);
  });

  it("rejects malformed questions or params and provides resilient runtime fallback", () => {
    expect(QuizEngineParamsSchema.safeParse({ questions: [] }).success).toBe(
      false,
    );
    expect(
      QuizQuestionSchema.safeParse({
        prompt: "缺少选项",
        options: ["A", "B"],
        correctIndex: 0,
      }).success,
    ).toBe(false);
    expect(
      QuizQuestionSchema.safeParse({
        prompt: "越界索引",
        options: ["A", "B", "C", "D"],
        correctIndex: 4,
      }).success,
    ).toBe(false);
    expect(() =>
      QuizEngineParamsSchema.parse({ pointsPerCorrect: 0 }),
    ).toThrow(QuizSchemaError);

    expect(resolveQuizEngineParams({ questions: "bad" })).toEqual(
      DEFAULT_QUIZ_ENGINE_PARAMS,
    );
  });
});

describe("QuizController state machine", () => {
  it("calculates correct/wrong scoring, combo streak bonus, and finishes after last question", () => {
    const scores: QuizScorePayload[] = [];
    const answers: QuizAnswerPayload[] = [];
    const finishes: QuizFinishPayload[] = [];

    const controller = new QuizController({
      params: {
        questions: CUSTOM_QUESTIONS,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs: 650,
      },
      durationMs: 20_000,
      callbacks: {
        onScore: (payload) => scores.push(payload),
        onAnswer: (payload) => answers.push(payload),
        onFinish: (payload) => finishes.push(payload),
      },
    });

    controller.start();
    expect(controller.getState().phase).toBe("answering");

    // Q1 correct: +25 (combo 1)
    expect(controller.selectOption(1)).toBe(true);
    let state = controller.getState();
    expect(state.phase).toBe("feedback");
    if (state.phase === "feedback") {
      expect(state.lastAnswer).toEqual({
        selectedIndex: 1,
        correctIndex: 1,
        isCorrect: true,
        pointsEarned: 25,
      });
    }
    expect(state.score).toBe(25);
    expect(state.combo).toBe(1);
    expect(controller.advanceAfterFeedback()).toBe(true);

    // Q2 correct: +25 + 5 = +30 (combo 2)
    expect(controller.selectOption(2)).toBe(true);
    state = controller.getState();
    expect(state.score).toBe(55);
    expect(state.combo).toBe(2);
    expect(state.maxCombo).toBe(2);
    expect(controller.advanceAfterFeedback()).toBe(true);

    // Q3 wrong: +0 (combo resets to 0, maxCombo stays 2)
    expect(controller.selectOption(3)).toBe(true);
    state = controller.getState();
    expect(state.score).toBe(55);
    expect(state.combo).toBe(0);
    expect(state.maxCombo).toBe(2);
    if (state.phase === "feedback") {
      expect(state.lastAnswer).toEqual({
        selectedIndex: 3,
        correctIndex: 0,
        isCorrect: false,
        pointsEarned: 0,
      });
    }
    expect(controller.advanceAfterFeedback()).toBe(true);

    // Q4 correct after streak break: +25 (combo 1)
    controller.tick(2400);
    expect(controller.selectOption(3)).toBe(true);
    expect(controller.advanceAfterFeedback()).toBe(true);

    const finalState = controller.getState();
    expect(finalState.phase).toBe("finished");
    if (finalState.phase === "finished") {
      expect(finalState.finishReason).toBe("completed");
    }
    expect(finalState.score).toBe(80);
    expect(finalState.correctCount).toBe(3);
    expect(finalState.maxCombo).toBe(2);
    expect(finalState.elapsedMs).toBe(2400);

    expect(scores).toEqual([
      { score: 25, delta: 25, combo: 1 },
      { score: 55, delta: 30, combo: 2 },
      { score: 55, delta: 0, combo: 0 },
      { score: 80, delta: 25, combo: 1 },
    ]);
    expect(answers).toHaveLength(4);
    expect(finishes).toEqual([
      {
        score: 80,
        elapsedMs: 2400,
        durationMs: 20_000,
        correctCount: 3,
        totalQuestions: 4,
        maxCombo: 2,
        answeredCount: 4,
        reason: "completed",
      },
    ]);
  });

  it("enforces double-answer lock during feedback and guards idle/finished phases", () => {
    const scores: QuizScorePayload[] = [];
    const controller = new QuizController({
      params: {
        questions: CUSTOM_QUESTIONS,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs: 650,
      },
      durationMs: 15_000,
      callbacks: {
        onScore: (payload) => scores.push(payload),
      },
    });

    // Ignored before start
    expect(controller.selectOption(1)).toBe(false);
    expect(controller.advanceAfterFeedback()).toBe(false);
    expect(controller.tick(500)).toBe(false);

    controller.start();
    // Invalid option indices ignored
    expect(controller.selectOption(-1)).toBe(false);
    expect(controller.selectOption(4)).toBe(false);
    expect(controller.selectOption(1.5)).toBe(false);

    // First answer locks option selection during feedback
    expect(controller.selectOption(1)).toBe(true);
    expect(controller.getState().phase).toBe("feedback");
    expect(controller.selectOption(1)).toBe(false);
    expect(controller.selectOption(0)).toBe(false);
    expect(scores).toHaveLength(1);
    expect(controller.getState().score).toBe(25);
  });

  it("finishes early when countdown timer expires and prevents duplicate finish events", () => {
    const progressEvents: QuizProgressPayload[] = [];
    const finishes: QuizFinishPayload[] = [];

    const controller = new QuizController({
      params: {
        questions: CUSTOM_QUESTIONS,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs: 650,
      },
      durationMs: 5000,
      callbacks: {
        onProgress: (payload) => progressEvents.push(payload),
        onFinish: (payload) => finishes.push(payload),
      },
    });

    controller.start();
    expect(controller.selectOption(1)).toBe(true);
    expect(controller.advanceAfterFeedback()).toBe(true);

    expect(controller.tick(2000)).toBe(true);
    expect(controller.getState().remainingMs).toBe(3000);
    expect(controller.getState().elapsedMs).toBe(2000);

    // Over-ticking clamps cleanly at 0 and finishes by timeout
    expect(controller.tick(4000)).toBe(true);
    const ended = controller.getState();
    expect(ended.phase).toBe("finished");
    if (ended.phase === "finished") {
      expect(ended.finishReason).toBe("timeout");
    }
    expect(ended.remainingMs).toBe(0);
    expect(ended.elapsedMs).toBe(5000);
    expect(ended.score).toBe(25);

    // Subsequent interactions are ignored
    expect(controller.tick(500)).toBe(false);
    expect(controller.selectOption(2)).toBe(false);
    expect(controller.advanceAfterFeedback()).toBe(false);
    expect(finishes).toHaveLength(1);
    expect(finishes[0]?.reason).toBe("timeout");
    expect(progressEvents[progressEvents.length - 1]).toEqual({
      remainingMs: 0,
      elapsedMs: 5000,
      progress: 1,
    });
  });

  it("finishes cleanly when timer expires during feedback phase", () => {
    const finishes: QuizFinishPayload[] = [];
    const controller = new QuizController({
      params: {
        questions: CUSTOM_QUESTIONS,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs: 650,
      },
      durationMs: 2000,
      callbacks: {
        onFinish: (payload) => finishes.push(payload),
      },
    });

    controller.start();
    controller.tick(1800);
    expect(controller.selectOption(1)).toBe(true);
    expect(controller.getState().phase).toBe("feedback");

    // Timer expires before advanceAfterFeedback runs
    expect(controller.tick(400)).toBe(true);
    const state = controller.getState();
    expect(state.phase).toBe("finished");
    if (state.phase === "finished") {
      expect(state.finishReason).toBe("timeout");
      expect(state.lastAnswer?.isCorrect).toBe(true);
    }
    expect(controller.advanceAfterFeedback()).toBe(false);
    expect(finishes).toHaveLength(1);
    expect(finishes[0]?.score).toBe(25);
  });

  it("resets cleanly to idle from mid-game or finished state for a fresh round", () => {
    const controller = new QuizController({
      params: {
        questions: CUSTOM_QUESTIONS,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs: 650,
      },
      durationMs: 10_000,
    });

    controller.start();
    controller.tick(3000);
    controller.selectOption(1);
    expect(controller.getState().score).toBe(25);

    const resetState = controller.reset();
    expect(resetState.phase).toBe("idle");
    expect(resetState.currentIndex).toBe(0);
    expect(resetState.score).toBe(0);
    expect(resetState.combo).toBe(0);
    expect(resetState.maxCombo).toBe(0);
    expect(resetState.correctCount).toBe(0);
    expect(resetState.remainingMs).toBe(10_000);
    expect(resetState.elapsedMs).toBe(0);
    expect(resetState.lastAnswer).toBeNull();

    // Can play a full new round after reset
    controller.start();
    expect(controller.getState().phase).toBe("answering");
    expect(controller.selectOption(1)).toBe(true);
    expect(controller.getState().score).toBe(25);
  });
});

describe("quiz-standard runtime DomScoreTimer integration", () => {
  interface StubEl {
    tagName: string;
    className: string;
    textContent: string;
    type: string;
    disabled: boolean;
    scrollTop: number;
    style: Record<string, string> & { setProperty(k: string, v: string): void };
    attributes: Record<string, string>;
    children: StubEl[];
    parentElement: StubEl | null;
    ownerDocument: { createElement(tag: string): StubEl };
    listeners: Record<string, Array<() => void>>;
    setAttribute(k: string, v: string): void;
    appendChild(c: StubEl): StubEl;
    append(...nodes: StubEl[]): void;
    removeChild(c: StubEl): StubEl;
    addEventListener(type: string, fn: () => void): void;
    removeEventListener(type: string, fn: () => void): void;
    click(): void;
  }

  function createFakeDom(): {
    container: StubEl;
    findAll: (pred: (el: StubEl) => boolean) => StubEl[];
  } {
    const doc = {
      createElement(tag: string): StubEl {
        const styleMap: Record<string, string> = {};
        const style = Object.assign(styleMap, {
          setProperty(k: string, v: string) {
            styleMap[k] = v;
          },
        });
        const el: StubEl = {
          tagName: tag.toUpperCase(),
          className: "",
          textContent: "",
          type: "",
          disabled: false,
          scrollTop: 0,
          style,
          attributes: {},
          children: [],
          parentElement: null,
          ownerDocument: doc,
          listeners: {},
          setAttribute(k, v) {
            el.attributes[k] = v;
          },
          appendChild(c) {
            c.parentElement = el;
            el.children.push(c);
            return c;
          },
          append(...nodes) {
            for (const n of nodes) el.appendChild(n);
          },
          removeChild(c) {
            el.children = el.children.filter((x) => x !== c);
            c.parentElement = null;
            return c;
          },
          addEventListener(type, fn) {
            (el.listeners[type] ??= []).push(fn);
          },
          removeEventListener(type, fn) {
            el.listeners[type] = (el.listeners[type] ?? []).filter((f) => f !== fn);
          },
          click() {
            if (el.disabled) return;
            for (const fn of el.listeners["click"] ?? []) fn();
          },
        };
        return el;
      },
    };
    const container = doc.createElement("div");
    const findAll = (pred: (el: StubEl) => boolean): StubEl[] => {
      const out: StubEl[] = [];
      const visit = (node: StubEl) => {
        if (pred(node)) out.push(node);
        for (const c of node.children) visit(c);
      };
      visit(container);
      return out;
    };
    return { container, findAll };
  }

  function makeSnapshot(
    durationSec: number,
    feedbackDelayMs = 400,
    questions = CUSTOM_QUESTIONS,
  ): ActivitySnapshot {
    return {
      activityId: parseActivityId("act-quiz-standard"),
      engineId: parseEngineId("quiz-standard"),
      title: "常规答题挑战",
      subtitle: "测试",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: DEFAULT_QUIZ_SKIN.themePrimary,
        accentColor: DEFAULT_QUIZ_SKIN.accentColor,
        themeBgTop: DEFAULT_QUIZ_SKIN.themeBgTop,
        themeBgBottom: DEFAULT_QUIZ_SKIN.themeBgBottom,
        cardBg: DEFAULT_QUIZ_SKIN.cardBg,
        badgeText: DEFAULT_QUIZ_SKIN.badgeText,
        bgImage: "",
      },
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 50,
        gameDurationSec: durationSec,
        rulesText: ["rule"],
      },
      share: {
        title: "常规答题挑战",
        description: "测试",
        imageUrl: "/assets/cover.jpg",
      },
      prizes: [
        {
          prizeId: parsePrizeId("q-miss-1"),
          kind: "none",
          name: "再接再厉",
          imageUrl: "/assets/miss.jpg",
          weight: 100,
        },
      ],
      engineParams: {
        questions,
        pointsPerCorrect: 25,
        streakBonus: 5,
        feedbackDelayMs,
      },
    };
  }

  it("enforces wall-clock deadline under delayed callbacks, pauses feedback delay cleanly, rejects post-deadline answers with 0 extra points, preserves MIN_REPORTED_DURATION_MS, applies skin CSS vars, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const { container, findAll } = createFakeDom();
      const runtime = createQuizRuntime(
        {
          container: container as unknown as HTMLElement,
          snapshot: makeSnapshot(10, 400),
          hostEnv: "browser",
          muted: false,
          emit: (ev) => events.push(ev),
        },
        { now: () => wallMs },
      );

      // Verify bindSkinCssVars applied on mount and applySkin
      const root = container.children[0]!;
      expect(root.style["--h5-theme-primary"]).toBe(DEFAULT_QUIZ_SKIN.themePrimary);
      expect(root.attributes["data-skin-primary"]).toBe(DEFAULT_QUIZ_SKIN.themePrimary);
      runtime.applySkin({ themePrimary: "#0EA5E9", accentColor: "#FACC15" });
      expect(root.style["--h5-theme-primary"]).toBe("#0EA5E9");
      expect(root.attributes["data-skin-primary"]).toBe("#0EA5E9");

      runtime.start();

      // Delayed callbacks: 4 ticks with 500ms wall-clock steps -> 2000ms elapsed
      for (let i = 0; i < 4; i += 1) {
        wallMs += 500;
        vi.advanceTimersByTime(100);
      }
      const lastProgress = [...events].reverse().find((e) => e.kind === "progress");
      expect(lastProgress?.kind === "progress" ? lastProgress.remainingMs : -1).toBe(8000);

      // Answer Q1 correctly (correctIndex = 1) -> enters 400ms feedback phase
      const getOptionButtons = () =>
        findAll((el) => el.tagName === "BUTTON" && el.className.startsWith("h5q-option"));
      getOptionButtons()[1]!.click();
      const scoreAfterQ1 = [...events].reverse().find((e) => e.kind === "score");
      expect(scoreAfterQ1?.kind === "score" ? scoreAfterQ1.score : -1).toBe(25);

      // Advance 200ms into feedback, then pause for 15_000ms wall time -> still on Q1 feedback
      wallMs += 200;
      vi.advanceTimersByTime(100);
      runtime.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      // Clicking options while paused must not trigger score events
      const scoreCountWhilePaused = events.filter((e) => e.kind === "score").length;
      for (const fn of getOptionButtons()[2]!.listeners["click"] ?? []) fn();
      expect(events.filter((e) => e.kind === "score")).toHaveLength(scoreCountWhilePaused);

      // Resume -> finish remaining 200ms of feedback -> advances to Q2
      runtime.resume();
      wallMs += 250;
      vi.advanceTimersByTime(100);
      expect(getOptionButtons()[2]!.disabled).toBe(false);

      // Post-deadline answer attempt must expire immediately with 0 extra points
      const scoreEventsBeforeDeadline = events.filter((e) => e.kind === "score").length;
      wallMs += 8_000;
      for (const fn of getOptionButtons()[2]!.listeners["click"] ?? []) fn();
      expect(events.filter((e) => e.kind === "score")).toHaveLength(scoreEventsBeforeDeadline);
      const finishEv = events.find((e) => e.kind === "finish");
      expect(finishEv).toBeDefined();
      if (finishEv?.kind === "finish") {
        expect(finishEv.score).toBe(25);
        expect(finishEv.durationMs).toBe(10_000);
      }
      runtime.destroy();

      // Early completion enforces MIN_REPORTED_DURATION_MS = 1600
      const fastEvents: GameEvent[] = [];
      const dom2 = createFakeDom();
      const fastRuntime = createQuizRuntime(
        {
          container: dom2.container as unknown as HTMLElement,
          snapshot: makeSnapshot(30, 0, [CUSTOM_QUESTIONS[0]]),
          hostEnv: "browser",
          muted: false,
          emit: (ev) => fastEvents.push(ev),
        },
        { now: () => wallMs },
      );
      fastRuntime.start();
      wallMs += 400;
      vi.advanceTimersByTime(100);
      const fastBtn = dom2.findAll((el) => el.tagName === "BUTTON")[1]!;
      fastBtn.click();
      const fastFinish = fastEvents.find((e) => e.kind === "finish");
      expect(fastFinish).toBeDefined();
      if (fastFinish?.kind === "finish") {
        expect(fastFinish.score).toBe(25);
        expect(fastFinish.durationMs).toBe(1600);
      }
      fastRuntime.destroy();

      // Destroy while paused prevents timer resurrection on resume()
      const events3: GameEvent[] = [];
      const dom3 = createFakeDom();
      const rt3 = createQuizRuntime(
        {
          container: dom3.container as unknown as HTMLElement,
          snapshot: makeSnapshot(10, 400),
          hostEnv: "browser",
          muted: false,
          emit: (ev) => events3.push(ev),
        },
        { now: () => wallMs },
      );
      rt3.start();
      wallMs += 500;
      vi.advanceTimersByTime(100);
      rt3.pause();
      rt3.destroy();
      const countAfterDestroy = events3.length;
      rt3.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events3.length).toBe(countAfterDestroy);

      // Score cap parity: 5x500=2500 config clamps controller, DOM summary, and finish event equally to 2000
      const capQuestions = Array.from({ length: 5 }, (_, idx) => ({
        id: `cap-${idx}`,
        prompt: `高分题 ${idx + 1}`,
        options: ["错1", "对", "错2", "错3"] as const,
        correctIndex: 1 as const,
      }));
      const capEvents: GameEvent[] = [];
      const capDom = createFakeDom();
      const capSnap = {
        ...makeSnapshot(30, 0),
        engineParams: {
          questions: capQuestions,
          pointsPerCorrect: 500,
          streakBonus: 0,
          feedbackDelayMs: 0,
        },
      };
      const capRt = createQuizRuntime(
        {
          container: capDom.container as unknown as HTMLElement,
          snapshot: capSnap,
          hostEnv: "browser",
          muted: false,
          emit: (ev) => capEvents.push(ev),
        },
        { now: () => wallMs },
      );
      capRt.start();
      for (let q = 0; q < 5; q += 1) {
        wallMs += 1000;
        vi.advanceTimersByTime(100);
        const btn = capDom.findAll((el) => el.tagName === "BUTTON")[1]!;
        btn.click();
      }
      const capFinish = capEvents.find((e) => e.kind === "finish");
      expect(capFinish).toBeDefined();
      if (capFinish?.kind === "finish") {
        expect(capFinish.score).toBe(2000);
      }
      const allText = capDom
        .findAll(() => true)
        .map((el) => el.textContent)
        .join(" ");
      expect(allText).toContain("得分 2000");
      expect(allText).not.toContain("得分 2500");
      capRt.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
