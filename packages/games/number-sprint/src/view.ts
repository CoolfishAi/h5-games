import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { NumberSprintState } from "./controller.js";
import type { NumberSprintSkinConfig } from "./manifest.js";

const NUMBER_SPRINT_CSS = `
.ns-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 10px 14px 18px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.ns-top-bar {
  width: 100%;
  max-width: 344px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ns-next-pill {
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  border: 2px solid var(--ns-active, #38bdf8);
  color: #f0f9ff;
  font-size: 14px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.ns-next-num {
  color: var(--ns-active, #38bdf8);
  font-size: 20px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
.ns-level-pill {
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #bae6fd;
  font-size: 12px;
  font-weight: 800;
}
.ns-board {
  width: 100%;
  max-width: 344px;
  aspect-ratio: 1 / 1;
  padding: 10px;
  border-radius: 20px;
  background: var(--ns-board-bg, #0f172a);
  border: 2px solid rgba(56, 189, 248, 0.55);
  box-shadow: 0 14px 28px rgba(0, 0, 0, 0.42);
  display: grid;
  gap: 8px;
  box-sizing: border-box;
}
.ns-cell {
  border-radius: 12px;
  border: 2px solid rgba(148, 163, 184, 0.34);
  background: #1e293b;
  color: #f8fafc;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  touch-action: manipulation;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.08s ease, background 0.12s ease, border-color 0.12s ease;
}
.ns-cell:active {
  transform: scale(0.94);
}
.ns-cell-3 { font-size: 32px; }
.ns-cell-4 { font-size: 24px; }
.ns-cell-5 { font-size: 19px; }
.ns-cell-done {
  background: var(--ns-done, #22c55e);
  border-color: #bbf7d0;
  color: #052e16;
  opacity: 0.72;
  cursor: default;
}
.ns-cell-wrong {
  background: #dc2626;
  border-color: #fecaca;
  color: #ffffff;
  animation: ns-shake 0.3s ease;
}
@keyframes ns-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  55% { transform: translateX(6px); }
  80% { transform: translateX(-3px); }
}
.ns-feedback {
  min-height: 26px;
  padding: 3px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  opacity: 0;
  transition: opacity 0.12s ease;
}
.ns-feedback-show { opacity: 1; }
.ns-feedback-tap {
  background: rgba(14, 165, 233, 0.9);
  color: #ffffff;
}
.ns-feedback-clear {
  background: #16a34a;
  color: #fef9c3;
  border: 1px solid #86efac;
}
.ns-feedback-wrong {
  background: #dc2626;
  color: #fee2e2;
}
`;

export interface NumberSprintView {
  applySkin(skin: NumberSprintSkinConfig): void;
  renderState(state: NumberSprintState): void;
  destroy(): void;
}

interface CellRef {
  readonly btn: HTMLButtonElement;
  readonly onClick: () => void;
  value: number;
}

export function createNumberSprintView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: NumberSprintSkinConfig;
  readonly initialState: NumberSprintState;
  readonly onTapNumber: (value: number) => void;
}): NumberSprintView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;
  let cellRefs: CellRef[] = [];
  let currentRenderedSize = 0;

  const stage = doc.createElement("div");
  stage.className = "ns-stage";
  stage.dataset["role"] = "number-sprint-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = NUMBER_SPRINT_CSS;
  stage.appendChild(styleEl);

  const topBar = doc.createElement("div");
  topBar.className = "ns-top-bar";

  const nextPill = doc.createElement("div");
  nextPill.className = "ns-next-pill";
  nextPill.dataset["role"] = "number-sprint-next";
  const nextLabel = doc.createElement("span");
  nextLabel.textContent = "下一数字:";
  const nextNum = doc.createElement("strong");
  nextNum.className = "ns-next-num";
  nextPill.append(nextLabel, nextNum);

  const levelPill = doc.createElement("span");
  levelPill.className = "ns-level-pill";

  topBar.append(nextPill, levelPill);

  const board = doc.createElement("div");
  board.className = "ns-board";
  board.dataset["role"] = "number-sprint-board";

  const feedbackEl = doc.createElement("div");
  feedbackEl.className = "ns-feedback";
  feedbackEl.setAttribute("role", "status");

  stage.append(topBar, board, feedbackEl);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const clearCellRefs = (): void => {
    for (const ref of cellRefs) {
      ref.btn.removeEventListener("click", ref.onClick);
    }
    cellRefs = [];
    board.textContent = "";
  };

  const ensureGridDom = (size: number): void => {
    if (currentRenderedSize === size && cellRefs.length === size * size) {
      return;
    }
    clearCellRefs();
    currentRenderedSize = size;
    board.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    board.style.gridTemplateRows = `repeat(${size}, 1fr)`;

    const total = size * size;
    for (let i = 0; i < total; i += 1) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.dataset["role"] = "number-sprint-cell";
      btn.dataset["cellIndex"] = String(i);
      const ref: CellRef = {
        btn,
        value: 0,
        onClick: () => {
          options.onTapNumber(ref.value);
        },
      };
      btn.addEventListener("click", ref.onClick);
      cellRefs.push(ref);
      board.appendChild(btn);
    }
  };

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
    stage.style.setProperty("--ns-primary", skin.themePrimary);
    stage.style.setProperty("--ns-accent", skin.accentColor);
    stage.style.setProperty("--ns-board-bg", skin.boardBg);
    stage.style.setProperty("--ns-active", skin.activeTileColor);
    stage.style.setProperty("--ns-done", skin.doneTileColor);

    nextNum.textContent = String(state.expectedNumber);
    levelPill.textContent = `第 ${state.boardNumber} 关 · ${state.gridSize}×${state.gridSize}`;

    ensureGridDom(state.gridSize);

    const sizeCls =
      state.gridSize <= 3
        ? "ns-cell-3"
        : state.gridSize === 4
          ? "ns-cell-4"
          : "ns-cell-5";

    for (let i = 0; i < cellRefs.length; i += 1) {
      const ref = cellRefs[i]!;
      const val = state.cells[i] ?? 0;
      ref.value = val;
      ref.btn.textContent = String(val);
      ref.btn.dataset["value"] = String(val);
      const isDone = val < state.expectedNumber;
      const isWrong = state.wrongCellValue === val;
      const cls = ["ns-cell", sizeCls];
      if (isDone) {
        cls.push("ns-cell-done");
      } else if (isWrong) {
        cls.push("ns-cell-wrong");
      }
      ref.btn.className = cls.join(" ");
      ref.btn.disabled = isDone || state.status !== "running";
      ref.btn.setAttribute("aria-label", `数字 ${val}${isDone ? " 已完成" : ""}`);
    }

    if (state.feedback) {
      feedbackEl.textContent = state.feedback.text;
      feedbackEl.className = `ns-feedback ns-feedback-show ns-feedback-${state.feedback.kind}`;
    } else {
      feedbackEl.textContent = "";
      feedbackEl.className = "ns-feedback";
    }
  };

  paint();

  return {
    applySkin(nextSkin: NumberSprintSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: NumberSprintState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      clearCellRefs();
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
