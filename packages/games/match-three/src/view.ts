import { bindSkinCssVars } from "@h5-games/dom-kit";
import { areAdjacentCells, type MatchThreeState } from "./controller.js";
import type { MatchThreeSkinConfig } from "./manifest.js";

const TILE_FALLBACKS = [
  { emoji: "🐰", bg: "linear-gradient(135deg, #f9a8d4, #ec4899)" },
  { emoji: "🐥", bg: "linear-gradient(135deg, #fde047, #f59e0b)" },
  { emoji: "🐼", bg: "linear-gradient(135deg, #6ee7b7, #10b981)" },
  { emoji: "🐱", bg: "linear-gradient(135deg, #7dd3fc, #0ea5e9)" },
  { emoji: "⭐", bg: "linear-gradient(135deg, #d8b4fe, #9333ea)" },
] as const;

const MATCH_THREE_CSS = `
.m3-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 8px 12px 14px;
  box-sizing: border-box;
  user-select: none;
  touch-action: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.m3-board {
  width: 100%;
  max-width: 344px;
  aspect-ratio: 1 / 1;
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: repeat(6, 1fr);
  gap: 5px;
  padding: 8px;
  border-radius: 22px;
  background: var(--m3-board, rgba(255, 255, 255, 0.86));
  border: 3px solid #ffffff;
  box-shadow: 0 14px 28px rgba(157, 23, 77, 0.24);
  box-sizing: border-box;
}
.m3-cell {
  position: relative;
  border: 2px solid transparent;
  border-radius: 12px;
  padding: 0;
  background: rgba(255, 255, 255, 0.6);
  overflow: hidden;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.1s ease, border-color 0.12s ease;
}
.m3-cell:active {
  transform: scale(0.92);
}
.m3-cell-selected {
  border-color: var(--m3-primary, #ec4899);
  box-shadow: 0 0 0 2px var(--m3-accent, #fde047), 0 4px 12px rgba(236, 72, 153, 0.45);
  transform: scale(1.06);
  z-index: 2;
}
.m3-tile-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.m3-tile-fallback {
  width: 100%;
  height: 100%;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  pointer-events: none;
}
.m3-tip {
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(131, 24, 67, 0.84);
  border: 1px solid rgba(254, 240, 138, 0.6);
  color: #fff1f2;
  font-size: 12px;
  font-weight: 800;
}
`;

export interface MatchThreeView {
  applySkin(skin: MatchThreeSkinConfig): void;
  renderState(state: MatchThreeState): void;
  destroy(): void;
}

function getTileImageUrl(skin: MatchThreeSkinConfig, kind: number): string {
  if (kind === 0) return skin.tile1Image;
  if (kind === 1) return skin.tile2Image;
  if (kind === 2) return skin.tile3Image;
  if (kind === 3) return skin.tile4Image;
  return skin.tile5Image;
}

export function createMatchThreeView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: MatchThreeSkinConfig;
  readonly initialState: MatchThreeState;
  readonly onSwap: (a: number, b: number) => "matched" | "invalid" | "ignored";
}): MatchThreeView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView;
  let skin = options.initialSkin;
  let state = options.initialState;
  let selectedIdx: number | null = null;
  let dragCellIdx: number | null = null;
  let dragStartX = 0;
  let dragStartY = 0;
  const brokenUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "m3-stage";
  stage.dataset["role"] = "match-three-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = MATCH_THREE_CSS;
  stage.appendChild(styleEl);

  const board = doc.createElement("div");
  board.className = "m3-board";
  board.dataset["role"] = "match-three-board";

  const cells: Array<{
    btn: HTMLButtonElement;
    img: HTMLImageElement;
    fallback: HTMLSpanElement;
    cleanup: () => void;
  }> = [];

  const totalCells = state.gridSize * state.gridSize;
  for (let i = 0; i < totalCells; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "m3-cell";
    btn.dataset["cellIndex"] = String(i);
    btn.setAttribute("aria-label", `糖果格子 ${i + 1}`);

    const img = doc.createElement("img");
    img.className = "m3-tile-img";
    img.alt = "";
    img.draggable = false;

    const fallback = doc.createElement("span");
    fallback.className = "m3-tile-fallback";

    const onImgError = (): void => {
      const failedSrc = img.getAttribute("src") ?? img.src;
      if (failedSrc) {
        brokenUrls.add(failedSrc);
      }
      img.style.display = "none";
      fallback.style.display = "flex";
    };
    img.addEventListener("error", onImgError);

    const onPointerDown = (event: PointerEvent): void => {
      dragCellIdx = i;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
    };

    const onCellPointerUp = (event: PointerEvent): void => {
      if (dragCellIdx === null) {
        return;
      }
      resolvePointerRelease(event, i);
    };

    btn.addEventListener("pointerdown", onPointerDown);
    btn.addEventListener("pointerup", onCellPointerUp);

    btn.append(img, fallback);
    board.appendChild(btn);
    cells.push({
      btn,
      img,
      fallback,
      cleanup: () => {
        img.removeEventListener("error", onImgError);
        btn.removeEventListener("pointerdown", onPointerDown);
        btn.removeEventListener("pointerup", onCellPointerUp);
      },
    });
  }

  const resolvePointerRelease = (event: PointerEvent, fallbackTapCell?: number): void => {
    const startCell = dragCellIdx;
    if (startCell === null) {
      return;
    }
    dragCellIdx = null;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 20) {
      const r = Math.floor(startCell / state.gridSize);
      const c = startCell % state.gridSize;
      let target = -1;
      if (Math.abs(dx) > Math.abs(dy)) {
        const nc = c + (dx > 0 ? 1 : -1);
        if (nc >= 0 && nc < state.gridSize) target = r * state.gridSize + nc;
      } else {
        const nr = r + (dy > 0 ? 1 : -1);
        if (nr >= 0 && nr < state.gridSize) target = nr * state.gridSize + c;
      }
      if (target >= 0) {
        selectedIdx = null;
        options.onSwap(startCell, target);
        paint();
        return;
      }
    }

    const tapCell = fallbackTapCell ?? startCell;
    if (selectedIdx === null) {
      selectedIdx = tapCell;
    } else if (selectedIdx === tapCell) {
      selectedIdx = null;
    } else if (areAdjacentCells(selectedIdx, tapCell, state.gridSize)) {
      const prev = selectedIdx;
      selectedIdx = null;
      options.onSwap(prev, tapCell);
    } else {
      selectedIdx = tapCell;
    }
    paint();
  };

  const onWindowPointerUp = (event: PointerEvent): void => {
    resolvePointerRelease(event);
  };
  const onPointerCancel = (): void => {
    dragCellIdx = null;
  };
  win?.addEventListener("pointerup", onWindowPointerUp);
  win?.addEventListener("pointercancel", onPointerCancel);
  board.addEventListener("pointercancel", onPointerCancel);

  const tip = doc.createElement("div");
  tip.className = "m3-tip";
  tip.textContent = "点击或滑动交换相邻萌宠，凑齐 3 个及以上即可连消得分";

  stage.append(board, tip);
  options.container.textContent = "";
  options.container.appendChild(stage);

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
    stage.style.setProperty("--m3-primary", skin.themePrimary);
    stage.style.setProperty("--m3-accent", skin.accentColor);
    stage.style.setProperty("--m3-board", skin.boardBg);

    for (let i = 0; i < cells.length; i += 1) {
      const slot = cells[i]!;
      const kind = state.board[i] ?? 0;
      const fb = TILE_FALLBACKS[kind % TILE_FALLBACKS.length]!;
      const url = getTileImageUrl(skin, kind);

      slot.btn.className =
        selectedIdx === i ? "m3-cell m3-cell-selected" : "m3-cell";
      slot.fallback.textContent = fb.emoji;
      slot.fallback.style.background = fb.bg;

      if (url && !brokenUrls.has(url)) {
        if (slot.img.getAttribute("src") !== url) {
          slot.img.style.display = "block";
          slot.fallback.style.display = "none";
          slot.img.src = url;
        }
      } else {
        slot.img.style.display = "none";
        slot.fallback.style.display = "flex";
      }
    }
  };

  paint();

  return {
    applySkin(nextSkin: MatchThreeSkinConfig): void {
      brokenUrls.clear();
      skin = nextSkin;
      paint();
    },
    renderState(nextState: MatchThreeState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      win?.removeEventListener("pointerup", onWindowPointerUp);
      win?.removeEventListener("pointercancel", onPointerCancel);
      board.removeEventListener("pointercancel", onPointerCancel);
      for (const c of cells) {
        c.cleanup();
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
