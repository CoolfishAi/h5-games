import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { QuizState } from "./controller.js";
import type { QuizSkinConfig } from "./manifest.js";
import { QUIZ_OPTION_LABELS, type QuizOptionIndex } from "./schema.js";
import { QUIZ_STAGE_CSS } from "./styles.js";

const OPTION_INDICES: readonly QuizOptionIndex[] = [0, 1, 2, 3];

interface OptionButtonRefs {
  readonly index: QuizOptionIndex;
  readonly button: HTMLButtonElement;
  readonly labelEl: HTMLSpanElement;
  readonly markEl: HTMLSpanElement;
  readonly onClick: () => void;
}

export interface QuizView {
  applySkin(skin: QuizSkinConfig): void;
  render(state: QuizState, pointsPerCorrect: number, paused: boolean): void;
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) {
    node.className = className;
  }
  return node;
}

export function resolveQuizRootClassName(skin: QuizSkinConfig): string {
  return skin.bgImage.trim().length > 0
    ? "h5q-root h5q-root-transparent"
    : "h5q-root";
}

export function createQuizView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: QuizSkinConfig;
  readonly onSelectOption: (optionIndex: QuizOptionIndex) => void;
}): QuizView {
  const { container, onSelectOption } = options;
  const doc = container.ownerDocument;

  const root = el(doc, "div", "h5q-root");
  const styleEl = el(doc, "style");
  styleEl.textContent = QUIZ_STAGE_CSS;
  root.appendChild(styleEl);

  const metaEl = el(doc, "div", "h5q-meta");
  const badgeEl = el(doc, "span", "h5q-badge");
  const comboEl = el(doc, "span", "h5q-combo");
  metaEl.append(badgeEl, comboEl);

  const progressWrap = el(doc, "div", "h5q-progress");
  const progressRow = el(doc, "div", "h5q-progress-row");
  const counterEl = el(doc, "span");
  const accuracyEl = el(doc, "span", "h5q-accuracy");
  progressRow.append(counterEl, accuracyEl);

  const progressTrack = el(doc, "div", "h5q-progress-track");
  const progressFill = el(doc, "div", "h5q-progress-fill");
  progressTrack.appendChild(progressFill);
  progressWrap.append(progressRow, progressTrack);

  const cardEl = el(doc, "section", "h5q-question-card");
  cardEl.setAttribute("aria-live", "polite");
  const qTagEl = el(doc, "span", "h5q-q-tag");
  const qPromptEl = el(doc, "h3", "h5q-q-prompt");
  cardEl.append(qTagEl, qPromptEl);

  const optionsWrap = el(doc, "div", "h5q-options");
  optionsWrap.setAttribute("role", "group");
  optionsWrap.setAttribute("aria-label", "答题选项");

  const optionRefs: OptionButtonRefs[] = OPTION_INDICES.map((index) => {
    const button = el(doc, "button", "h5q-option");
    button.type = "button";
    const letterEl = el(doc, "span", "h5q-opt-letter");
    letterEl.textContent = QUIZ_OPTION_LABELS[index];
    const labelEl = el(doc, "span", "h5q-opt-label");
    const markEl = el(doc, "span", "h5q-opt-mark");
    markEl.setAttribute("aria-hidden", "true");
    button.append(letterEl, labelEl, markEl);

    const onClick = (): void => {
      onSelectOption(index);
    };
    button.addEventListener("click", onClick);
    optionsWrap.appendChild(button);
    return { index, button, labelEl, markEl, onClick };
  });

  const feedbackEl = el(doc, "div", "h5q-feedback h5q-feedback-hidden");
  feedbackEl.setAttribute("role", "status");
  const feedbackTitleEl = el(doc, "p", "h5q-feedback-title");
  const feedbackDescEl = el(doc, "p", "h5q-feedback-desc");
  feedbackEl.append(feedbackTitleEl, feedbackDescEl);

  root.append(metaEl, progressWrap, cardEl, optionsWrap, feedbackEl);
  container.textContent = "";
  container.appendChild(root);

  let lastQuestionIndex = -1;

  const applySkin = (skin: QuizSkinConfig): void => {
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    root.className = resolveQuizRootClassName(skin);
    root.style.setProperty("--h5q-primary", skin.themePrimary);
    root.style.setProperty("--h5q-secondary", skin.accentColor);
    root.style.setProperty("--h5q-bg-top", skin.themeBgTop);
    root.style.setProperty("--h5q-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--h5q-card-bg", skin.cardBg);
    badgeEl.textContent = skin.badgeText;
  };

  const render = (state: QuizState, pointsPerCorrect: number, paused: boolean): void => {
    const questionNumber = state.currentIndex + 1;
    counterEl.textContent = `第 ${questionNumber} / ${state.totalQuestions} 题`;
    accuracyEl.textContent = `答对 ${state.correctCount} 题`;
    const pct = state.totalQuestions > 0
      ? Math.min(100, Math.round((questionNumber / state.totalQuestions) * 100))
      : 0;
    progressFill.style.width = `${pct}%`;

    if (state.combo >= 2) {
      comboEl.textContent = `🔥 ${state.combo} 连对`;
      comboEl.className = "h5q-combo h5q-combo-hot";
    } else if (state.combo === 1) {
      comboEl.textContent = "连对 x1";
      comboEl.className = "h5q-combo";
    } else {
      comboEl.textContent = `答对 +${pointsPerCorrect} 分`;
      comboEl.className = "h5q-combo";
    }

    qTagEl.textContent = `Q${questionNumber}`;
    qPromptEl.textContent = state.currentQuestion.prompt;

    if (lastQuestionIndex !== state.currentIndex) {
      lastQuestionIndex = state.currentIndex;
      root.scrollTop = 0;
    }

    const canSelect = state.phase === "answering" && !paused;
    for (const ref of optionRefs) {
      ref.labelEl.textContent = state.currentQuestion.options[ref.index];
      ref.button.disabled = !canSelect;
      ref.markEl.textContent = "";
      ref.button.className = "h5q-option";

      if (state.phase === "feedback") {
        const answer = state.lastAnswer;
        if (ref.index === answer.correctIndex) {
          ref.button.className = "h5q-option h5q-option-correct";
          ref.markEl.textContent = "✓";
        } else if (!answer.isCorrect && ref.index === answer.selectedIndex) {
          ref.button.className = "h5q-option h5q-option-wrong";
          ref.markEl.textContent = "✕";
        } else {
          ref.button.className = "h5q-option h5q-option-dim";
        }
      }
    }

    switch (state.phase) {
      case "idle":
      case "answering": {
        feedbackEl.className = "h5q-feedback h5q-feedback-hidden";
        feedbackTitleEl.textContent = "";
        feedbackDescEl.textContent = "";
        return;
      }
      case "feedback": {
        const answer = state.lastAnswer;
        if (answer.isCorrect) {
          const bonusNote = state.combo >= 2 ? "（含连对加成）" : "";
          feedbackEl.className = "h5q-feedback h5q-feedback-correct";
          feedbackTitleEl.textContent = `✓ 回答正确！+${answer.pointsEarned} 分${bonusNote}`;
        } else {
          feedbackEl.className = "h5q-feedback h5q-feedback-wrong";
          feedbackTitleEl.textContent = `✕ 回答错误 · 正确答案：${QUIZ_OPTION_LABELS[answer.correctIndex]}`;
        }
        feedbackDescEl.textContent = state.currentQuestion.explanation;
        return;
      }
      case "finished": {
        feedbackEl.className = "h5q-feedback h5q-feedback-summary";
        feedbackTitleEl.textContent =
          state.finishReason === "timeout"
            ? "⏰ 时间到，本轮答题结束"
            : "🎉 全部题目挑战完成";
        feedbackDescEl.textContent = `得分 ${state.score} · 答对 ${state.correctCount}/${state.totalQuestions} 题 · 最高连对 ${state.maxCombo}`;
        return;
      }
      default: {
        const _exhaustive: never = state;
        return _exhaustive;
      }
    }
  };

  applySkin(options.initialSkin);

  return {
    applySkin,
    render,
    destroy(): void {
      for (const ref of optionRefs) {
        ref.button.removeEventListener("click", ref.onClick);
      }
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
