import type { PianoTilesState } from "./controller.js";
import type { PianoTilesSkinConfig } from "./manifest.js";

const LANE_KEYS = ["D", "F", "J", "K"] as const;

const PIANO_TILES_CSS = `
.pt-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10px 14px 16px;
  gap: 10px;
  box-sizing: border-box;
  user-select: none;
  touch-action: manipulation;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.pt-board {
  width: 100%;
  max-width: 344px;
  flex: 1;
  min-height: 360px;
  max-height: 520px;
  display: grid;
  grid-template-rows: repeat(5, 1fr);
  gap: 6px;
  padding: 8px;
  border-radius: 22px;
  background: rgba(15, 23, 42, 0.38);
  border: 2px solid rgba(255, 255, 255, 0.42);
  box-shadow: 0 14px 32px rgba(30, 27, 75, 0.32);
  box-sizing: border-box;
}
.pt-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.pt-cell {
  position: relative;
  border-radius: 12px;
  border: 1.5px solid rgba(255, 255, 255, 0.55);
  background: rgba(255, 255, 255, 0.84);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: transform 0.07s ease, background 0.1s ease;
}
.pt-cell:active {
  transform: scale(0.95);
}
.pt-cell-black {
  background: linear-gradient(180deg, #312e81 0%, var(--pt-tile, #1e1b4b) 100%);
  border-color: var(--pt-accent, #38bdf8);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.28), 0 4px 12px rgba(30, 27, 75, 0.45);
}
.pt-row-target .pt-cell-black {
  background: linear-gradient(180deg, var(--pt-primary, #6366f1) 0%, var(--pt-tile, #1e1b4b) 100%);
  border: 2px solid #fde047;
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.65), inset 0 2px 0 rgba(255, 255, 255, 0.4);
}
.pt-row-target .pt-cell-white {
  background: rgba(255, 255, 255, 0.94);
}
.pt-cell-wrong {
  background: var(--pt-wrong, #ef4444) !important;
  border-color: #fef08a !important;
}
.pt-note-glyph {
  font-size: 22px;
  font-weight: 900;
  color: #fde047;
  pointer-events: none;
}
.pt-key-hint {
  font-size: 11px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.85);
  margin-top: 2px;
  pointer-events: none;
}
.pt-key-hint-white {
  color: rgba(71, 85, 105, 0.55);
}
.pt-footer-tip {
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(30, 27, 75, 0.8);
  border: 1px solid rgba(196, 181, 253, 0.55);
  color: #f5f3ff;
  font-size: 12px;
  font-weight: 700;
}
`;

export interface PianoTilesView {
  applySkin(skin: PianoTilesSkinConfig): void;
  renderState(state: PianoTilesState): void;
  destroy(): void;
}

function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function createPianoTilesView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: PianoTilesSkinConfig;
  readonly initialState: PianoTilesState;
  readonly isActive?: () => boolean;
  readonly onTapLane: (lane: number) => void;
}): PianoTilesView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView;
  let skin = options.initialSkin;
  let state = options.initialState;
  let wrongFlashLane: number | null = null;
  let wrongFlashTimer: ReturnType<typeof setTimeout> | null = null;
  let lastFeedbackSeq = 0;

  const stage = doc.createElement("div");
  stage.className = "pt-stage";
  stage.dataset["role"] = "piano-tiles-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = PIANO_TILES_CSS;
  stage.appendChild(styleEl);

  const board = doc.createElement("div");
  board.className = "pt-board";
  board.dataset["role"] = "piano-tiles-board";

  const rowEls: HTMLDivElement[] = [];
  const cellGrid: HTMLButtonElement[][] = [];
  const cleanupListeners: Array<() => void> = [];

  for (let r = 0; r < 5; r += 1) {
    const rowEl = doc.createElement("div");
    rowEl.className = r === 4 ? "pt-row pt-row-target" : "pt-row";
    const rowCells: HTMLButtonElement[] = [];
    for (let c = 0; c < 4; c += 1) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "pt-cell pt-cell-white";
      btn.dataset["row"] = String(r);
      btn.dataset["lane"] = String(c);
      btn.setAttribute("aria-label", `轨道 ${c + 1}`);
      if (r === 4) {
        const onDown = (): void => {
          options.onTapLane(c);
        };
        btn.addEventListener("pointerdown", onDown);
        cleanupListeners.push(() => btn.removeEventListener("pointerdown", onDown));
      } else {
        btn.style.cursor = "default";
      }
      rowEl.appendChild(btn);
      rowCells.push(btn);
    }
    rowEls.push(rowEl);
    cellGrid.push(rowCells);
    board.appendChild(rowEl);
  }

  const tip = doc.createElement("div");
  tip.className = "pt-footer-tip";
  tip.textContent = "点击最底行亮起音块（支持键盘 D / F / J / K），每 5 连击 +5 分";

  const onKeyDown = (event: KeyboardEvent): void => {
    const active = options.isActive
      ? options.isActive()
      : state.kind === "running";
    if (!active || isEditableTarget(event.target)) {
      return;
    }
    const code = event.code;
    const laneIdx =
      code === "KeyD"
        ? 0
        : code === "KeyF"
          ? 1
          : code === "KeyJ"
            ? 2
            : code === "KeyK"
              ? 3
              : -1;
    if (laneIdx >= 0) {
      options.onTapLane(laneIdx);
    }
  };
  win?.addEventListener("keydown", onKeyDown);

  stage.append(board, tip);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const paint = (): void => {
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--pt-primary", skin.themePrimary);
    stage.style.setProperty("--pt-accent", skin.accentColor);
    stage.style.setProperty("--pt-tile", skin.tileColor);
    stage.style.setProperty("--pt-wrong", skin.wrongFlashColor);

    if (
      state.lastFeedback &&
      state.lastFeedback.seq !== lastFeedbackSeq
    ) {
      lastFeedbackSeq = state.lastFeedback.seq;
      if (state.lastFeedback.kind === "wrong") {
        wrongFlashLane = state.lastFeedback.lane;
        if (wrongFlashTimer !== null) clearTimeout(wrongFlashTimer);
        wrongFlashTimer = setTimeout(() => {
          wrongFlashLane = null;
          wrongFlashTimer = null;
          paintCells();
        }, 220);
      }
    }
    paintCells();
  };

  const paintCells = (): void => {
    for (let r = 0; r < 5; r += 1) {
      const targetLane = state.rows[r];
      const rowCells = cellGrid[r]!;
      for (let c = 0; c < 4; c += 1) {
        const cell = rowCells[c]!;
        const isBlack = c === targetLane;
        const isWrong = r === 4 && wrongFlashLane === c;
        cell.className = isWrong
          ? "pt-cell pt-cell-wrong"
          : isBlack
            ? "pt-cell pt-cell-black"
            : "pt-cell pt-cell-white";
        cell.textContent = "";
        if (isBlack) {
          const note = doc.createElement("span");
          note.className = "pt-note-glyph";
          note.textContent = r === 4 ? "♪" : "♫";
          cell.appendChild(note);
        }
        if (r === 4) {
          const k = doc.createElement("span");
          k.className = isBlack ? "pt-key-hint" : "pt-key-hint pt-key-hint-white";
          k.textContent = LANE_KEYS[c]!;
          cell.appendChild(k);
        }
      }
    }
  };

  paint();

  return {
    applySkin(nextSkin: PianoTilesSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: PianoTilesState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      if (wrongFlashTimer !== null) {
        clearTimeout(wrongFlashTimer);
        wrongFlashTimer = null;
      }
      for (const off of cleanupListeners) {
        off();
      }
      win?.removeEventListener("keydown", onKeyDown);
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
