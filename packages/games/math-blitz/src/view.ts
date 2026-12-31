import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { MathBlitzState } from "./controller.js";
import type { MathBlitzSkinConfig } from "./manifest.js";

const MATH_BLITZ_CSS = `
.mb-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 12px 16px 20px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.mb-round-badge {
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(2, 44, 34, 0.9);
  border: 1.5px solid var(--mb-chalk, #fde047);
  color: var(--mb-chalk, #fde047);
  font-size: 12px;
  font-weight: 800;
}
.mb-board {
  width: 100%;
  max-width: 334px;
  min-height: 168px;
  padding: 24px 16px;
  border-radius: 22px;
  background: var(--mb-board-bg, #064e3b);
  border: 5px solid #92400e;
  box-shadow:
    inset 0 0 0 2px rgba(253, 224, 71, 0.35),
    0 14px 30px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  box-sizing: border-box;
}
.mb-board-shake {
  animation: mb-shake 0.32s ease;
}
@keyframes mb-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-8px); }
  45% { transform: translateX(8px); }
  72% { transform: translateX(-4px); }
}
.mb-expression {
  font-size: 46px;
  font-weight: 900;
  color: var(--mb-chalk, #fde047);
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 3px 12px rgba(253, 224, 71, 0.25);
}
.mb-sub-hint {
  font-size: 12px;
  font-weight: 700;
  color: #a7f3d0;
}
.mb-feedback {
  min-height: 26px;
  padding: 3px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  opacity: 0;
  transition: opacity 0.12s ease;
}
.mb-feedback-show { opacity: 1; }
.mb-feedback-correct {
  background: #10b981;
  color: #022c22;
}
.mb-feedback-wrong {
  background: #ef4444;
  color: #fee2e2;
}
.mb-choices {
  width: 100%;
  max-width: 334px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.mb-choice-btn {
  height: 68px;
  border-radius: 18px;
  border: 2.5px solid var(--mb-chalk, #fde047);
  background: rgba(6, 78, 59, 0.94);
  color: #fef9c3;
  font-size: 28px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  touch-action: manipulation;
  box-shadow: 0 5px 0 #022c22, 0 10px 18px rgba(0, 0, 0, 0.3);
  transition: transform 0.08s ease;
}
.mb-choice-btn:active {
  transform: translateY(3px);
}
`;

export interface MathBlitzView {
  applySkin(skin: MathBlitzSkinConfig): void;
  renderState(state: MathBlitzState): void;
  destroy(): void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }
  if ("isContentEditable" in target && Boolean(target.isContentEditable)) {
    return true;
  }
  if ("tagName" in target && typeof target.tagName === "string") {
    const tag = target.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }
  return false;
}

export function createMathBlitzView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: MathBlitzSkinConfig;
  readonly initialState: MathBlitzState;
  readonly onSubmitChoice: (choice: number) => void;
  readonly onSubmitIndex: (index: number) => void;
}): MathBlitzView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView ?? null;
  let skin = options.initialSkin;
  let state = options.initialState;

  const stage = doc.createElement("div");
  stage.className = "mb-stage";
  stage.dataset["role"] = "math-blitz-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = MATH_BLITZ_CSS;
  stage.appendChild(styleEl);

  const roundBadge = doc.createElement("span");
  roundBadge.className = "mb-round-badge";

  const board = doc.createElement("div");
  board.className = "mb-board";
  board.dataset["role"] = "math-blitz-board";

  const expression = doc.createElement("div");
  expression.className = "mb-expression";
  expression.dataset["role"] = "math-blitz-expression";

  const subHint = doc.createElement("span");
  subHint.className = "mb-sub-hint";

  board.append(expression, subHint);

  const feedbackEl = doc.createElement("div");
  feedbackEl.className = "mb-feedback";
  feedbackEl.setAttribute("role", "status");

  const choicesWrap = doc.createElement("div");
  choicesWrap.className = "mb-choices";
  choicesWrap.dataset["role"] = "math-blitz-choices";

  const choiceRefs: Array<{
    readonly btn: HTMLButtonElement;
    readonly onClick: () => void;
    value: number;
  }> = [];

  for (let i = 0; i < 4; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "mb-choice-btn";
    btn.dataset["role"] = "math-blitz-choice";
    btn.dataset["choiceIndex"] = String(i);
    const ref = {
      btn,
      value: 0,
      onClick: () => {
        options.onSubmitChoice(ref.value);
      },
    };
    btn.addEventListener("click", ref.onClick);
    choiceRefs.push(ref);
    choicesWrap.appendChild(btn);
  }

  stage.append(roundBadge, board, feedbackEl, choicesWrap);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (state.status !== "running" || isEditableTarget(event.target)) {
      return;
    }
    const idx = Number.parseInt(event.key, 10) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < 4) {
      event.preventDefault();
      options.onSubmitIndex(idx);
    }
  };
  win?.addEventListener?.("keydown", onKeyDown);

  const paint = (): void => {
    bindSkinCssVars(stage, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--mb-primary", skin.themePrimary);
    stage.style.setProperty("--mb-accent", skin.accentColor);
    stage.style.setProperty("--mb-board-bg", skin.boardBg);
    stage.style.setProperty("--mb-chalk", skin.chalkAccent);

    roundBadge.textContent =
      state.round.roundNumber >= 5
        ? `第 ${state.round.roundNumber} 题 · 已解锁乘法`
        : `第 ${state.round.roundNumber} 题 · 加减热身`;

    board.className = state.shakeActive ? "mb-board mb-board-shake" : "mb-board";
    expression.textContent = state.round.expression;
    subHint.textContent =
      state.combo >= 2
        ? `当前 ${state.combo} 连击，再答对冲奖励`
        : "快速点击正确答案";

    if (state.feedback) {
      feedbackEl.textContent = state.feedback.text;
      feedbackEl.className = `mb-feedback mb-feedback-show mb-feedback-${state.feedback.kind}`;
    } else {
      feedbackEl.textContent = "";
      feedbackEl.className = "mb-feedback";
    }

    for (let i = 0; i < choiceRefs.length; i += 1) {
      const ref = choiceRefs[i]!;
      const val = state.round.choices[i] ?? 0;
      ref.value = val;
      ref.btn.textContent = String(val);
      ref.btn.disabled = state.status !== "running";
      ref.btn.setAttribute("aria-label", `答案 ${val}`);
    }
  };

  paint();

  return {
    applySkin(nextSkin: MathBlitzSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: MathBlitzState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      win?.removeEventListener?.("keydown", onKeyDown);
      for (const ref of choiceRefs) {
        ref.btn.removeEventListener("click", ref.onClick);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
