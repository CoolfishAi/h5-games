import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { SlidingPuzzleSnapshot } from "./controller.js";
import type { SlidingPuzzleSkin } from "./manifest.js";

export interface SlidingPuzzleView {
  applySkin(skin: SlidingPuzzleSkin): void;
  render(snapshot: SlidingPuzzleSnapshot): void;
  destroy(): void;
}

const FALLBACK_TILE_PALETTE = [
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#10B981",
  "#06B6D4",
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
];

const STYLE_ID = "h5g-sliding-puzzle-style";

const CSS_TEXT = `
.h5sp-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 68px 16px 24px;
  box-sizing: border-box;
  user-select: none;
  -webkit-user-select: none;
}
.h5sp-bar {
  width: 100%;
  max-width: 332px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.h5sp-pill {
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(41, 21, 10, 0.72);
  border: 1px solid rgba(254, 243, 199, 0.34);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.h5sp-peek-btn {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(253, 230, 138, 0.55);
  background: var(--sp-primary, #d97706);
  color: #fffbeb;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.12s ease, opacity 0.12s ease;
}
.h5sp-peek-btn:active {
  transform: scale(0.95);
}
.h5sp-peek-btn[aria-pressed="true"] {
  background: #fffbeb;
  color: #78350f;
}
.h5sp-frame {
  position: relative;
  width: min(332px, calc(100vw - 32px));
  aspect-ratio: 1 / 1;
  padding: 10px;
  box-sizing: border-box;
  border-radius: 22px;
  background: var(--sp-board-bg, #fffbeb);
  border: 3px solid var(--sp-accent, #f59e0b);
  box-shadow: 0 18px 36px rgba(41, 21, 10, 0.42), inset 0 2px 0 rgba(255, 255, 255, 0.85);
}
.h5sp-frame.h5sp-clear-flash {
  box-shadow: 0 0 0 4px #fde047, 0 20px 42px rgba(245, 158, 11, 0.58);
}
.h5sp-grid {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 6px;
}
.h5sp-cell {
  position: relative;
  border: 0;
  border-radius: 12px;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  background-repeat: no-repeat;
  box-shadow: 0 4px 10px rgba(41, 21, 10, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.5);
  transition: transform 0.11s ease, box-shadow 0.15s ease;
}
.h5sp-cell:active {
  transform: scale(0.96);
}
.h5sp-cell[data-home="true"] {
  box-shadow: 0 0 0 2px #facc15, 0 4px 10px rgba(41, 21, 10, 0.22);
}
.h5sp-cell-blank {
  border-radius: 12px;
  background: rgba(120, 53, 15, 0.12);
  border: 2px dashed rgba(180, 83, 9, 0.28);
  pointer-events: none;
}
.h5sp-badge {
  position: absolute;
  top: 5px;
  left: 5px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(41, 21, 10, 0.72);
  color: #fffbeb;
  font-size: 11px;
  font-weight: 800;
  line-height: 20px;
  text-align: center;
  box-sizing: border-box;
}
.h5sp-cell[data-home="true"] .h5sp-badge {
  background: #d97706;
  color: #fffbeb;
}
.h5sp-fallback-num {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 32px;
  font-weight: 900;
  color: #ffffff;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
.h5sp-peek-overlay {
  position: absolute;
  inset: 10px;
  border-radius: 14px;
  overflow: hidden;
  background: #29150a;
  border: 2px solid #fde047;
  display: none;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 5;
}
.h5sp-peek-overlay.h5sp-peek-open {
  display: flex;
}
.h5sp-peek-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.h5sp-peek-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 8px;
  box-sizing: border-box;
  background: #fffbeb;
}
.h5sp-peek-fallback-cell {
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 24px;
  font-weight: 900;
  color: #ffffff;
}
.h5sp-hint {
  margin: 0;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(41, 21, 10, 0.76);
  border: 1px solid rgba(254, 243, 199, 0.34);
  font-size: 12px;
  font-weight: 700;
  color: #fef3c7;
}
`;

function ensureStyles(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS_TEXT;
  document.head.appendChild(style);
}

export function createSlidingPuzzleView(
  container: HTMLElement,
  initialSkin: SlidingPuzzleSkin,
  handlers: {
    readonly onSlide: (index: number) => void;
    readonly onTogglePeek: () => void;
  },
): SlidingPuzzleView {
  ensureStyles();

  let currentSkin = initialSkin;
  let imageReady = false;
  let imageSeq = 0;
  let activeProbe: HTMLImageElement | null = null;
  let lastSnapshot: SlidingPuzzleSnapshot | null = null;

  const root = document.createElement("div");
  root.className = "h5sp-root";

  const bar = document.createElement("div");
  bar.className = "h5sp-bar";

  const progressPill = document.createElement("span");
  progressPill.className = "h5sp-pill";
  progressPill.textContent = "已归位 0/8 · 已拼 0 幅";

  const peekBtn = document.createElement("button");
  peekBtn.type = "button";
  peekBtn.className = "h5sp-peek-btn";
  peekBtn.textContent = "原图提示";
  peekBtn.setAttribute("aria-pressed", "false");

  bar.append(progressPill, peekBtn);

  const frame = document.createElement("div");
  frame.className = "h5sp-frame";

  const grid = document.createElement("div");
  grid.className = "h5sp-grid";
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", "九宫格拼图棋盘");

  const peekOverlay = document.createElement("div");
  peekOverlay.className = "h5sp-peek-overlay";
  peekOverlay.setAttribute("role", "button");
  peekOverlay.setAttribute("aria-label", "关闭原图提示");

  frame.append(grid, peekOverlay);

  const hint = document.createElement("p");
  hint.className = "h5sp-hint";
  hint.textContent = "点击空位旁的拼块滑动还原 · 每幅 +80 分";

  root.append(bar, frame, hint);
  container.innerHTML = "";
  container.appendChild(root);

  const onPeekClick = (): void => {
    handlers.onTogglePeek();
  };
  peekBtn.addEventListener("click", onPeekClick);
  peekOverlay.addEventListener("click", onPeekClick);

  const onGridClick = (ev: MouseEvent): void => {
    if (!(ev.target instanceof Element)) return;
    const btn = ev.target.closest("button[data-sp-index]");
    if (!(btn instanceof HTMLButtonElement)) return;
    const idx = Number(btn.dataset.spIndex);
    if (Number.isInteger(idx)) handlers.onSlide(idx);
  };
  grid.addEventListener("click", onGridClick);

  const updatePeekContent = (): void => {
    peekOverlay.innerHTML = "";
    if (imageReady && currentSkin.puzzleImage) {
      const img = document.createElement("img");
      img.className = "h5sp-peek-img";
      img.src = currentSkin.puzzleImage;
      img.alt = "拼图原画参考";
      peekOverlay.appendChild(img);
    } else {
      const fb = document.createElement("div");
      fb.className = "h5sp-peek-fallback";
      for (let i = 1; i <= 8; i += 1) {
        const c = document.createElement("div");
        c.className = "h5sp-peek-fallback-cell";
        c.style.background = FALLBACK_TILE_PALETTE[i - 1]!;
        c.textContent = String(i);
        fb.appendChild(c);
      }
      const blank = document.createElement("div");
      blank.className = "h5sp-cell-blank";
      fb.appendChild(blank);
      peekOverlay.appendChild(fb);
    }
  };

  const renderTiles = (snapshot: SlidingPuzzleSnapshot): void => {
    lastSnapshot = snapshot;
    progressPill.textContent = `已归位 ${snapshot.homeCount}/8 · 已拼 ${snapshot.clears} 幅`;
    peekBtn.setAttribute("aria-pressed", snapshot.peeking ? "true" : "false");
    peekBtn.textContent = snapshot.peeking ? "收起原图" : "原图提示";
    peekOverlay.classList.toggle("h5sp-peek-open", snapshot.peeking);
    frame.classList.toggle("h5sp-clear-flash", snapshot.clearFlash);

    grid.innerHTML = "";
    for (let idx = 0; idx < 9; idx += 1) {
      const val = snapshot.tiles[idx] ?? 0;
      if (val === 0) {
        const blank = document.createElement("div");
        blank.className = "h5sp-cell-blank";
        blank.setAttribute("aria-hidden", "true");
        grid.appendChild(blank);
        continue;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "h5sp-cell";
      btn.dataset.spIndex = String(idx);
      const isHome = idx === val - 1;
      btn.dataset.home = isHome ? "true" : "false";
      btn.setAttribute("aria-label", `拼块 ${val}`);

      if (imageReady && currentSkin.puzzleImage) {
        const origRow = Math.floor((val - 1) / 3);
        const origCol = (val - 1) % 3;
        btn.style.backgroundImage = `url("${currentSkin.puzzleImage.replace(/"/g, '\\"')}")`;
        btn.style.backgroundSize = "300% 300%";
        btn.style.backgroundPosition = `${origCol * 50}% ${origRow * 50}%`;
      } else {
        btn.style.background = FALLBACK_TILE_PALETTE[(val - 1) % 8]!;
        const num = document.createElement("span");
        num.className = "h5sp-fallback-num";
        num.textContent = String(val);
        btn.appendChild(num);
      }

      const badge = document.createElement("span");
      badge.className = "h5sp-badge";
      badge.textContent = String(val);
      btn.appendChild(badge);
      grid.appendChild(btn);
    }
  };

  const probePuzzleImage = (url: string): void => {
    imageSeq += 1;
    const seq = imageSeq;
    if (activeProbe) {
      activeProbe.onload = null;
      activeProbe.onerror = null;
      activeProbe = null;
    }
    if (!url || typeof Image === "undefined") {
      imageReady = false;
      updatePeekContent();
      if (lastSnapshot) renderTiles(lastSnapshot);
      return;
    }
    const probe = new Image();
    activeProbe = probe;
    probe.onload = () => {
      if (seq !== imageSeq) return;
      imageReady = probe.naturalWidth > 0;
      updatePeekContent();
      if (lastSnapshot) renderTiles(lastSnapshot);
    };
    probe.onerror = () => {
      if (seq !== imageSeq) return;
      imageReady = false;
      updatePeekContent();
      if (lastSnapshot) renderTiles(lastSnapshot);
    };
    probe.src = url;
  };

  const applySkin = (skin: SlidingPuzzleSkin): void => {
    const prevImg = currentSkin.puzzleImage;
    currentSkin = skin;
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    root.style.setProperty("--sp-primary", skin.themePrimary);
    root.style.setProperty("--sp-accent", skin.accentColor);
    root.style.setProperty("--sp-board-bg", skin.boardBg);
    if (!skin.bgImage) {
      root.style.background = `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    } else {
      root.style.background = "transparent";
    }
    if (skin.puzzleImage !== prevImg || !activeProbe) {
      probePuzzleImage(skin.puzzleImage);
    }
  };

  applySkin(initialSkin);

  return {
    applySkin,
    render: renderTiles,
    destroy(): void {
      imageSeq += 1;
      if (activeProbe) {
        activeProbe.onload = null;
        activeProbe.onerror = null;
        activeProbe = null;
      }
      peekBtn.removeEventListener("click", onPeekClick);
      peekOverlay.removeEventListener("click", onPeekClick);
      grid.removeEventListener("click", onGridClick);
      root.remove();
    },
  };
}
