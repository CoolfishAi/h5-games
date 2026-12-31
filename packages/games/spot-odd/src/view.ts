import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { SpotOddSnapshot } from "./controller.js";
import type { SpotOddSkin } from "./manifest.js";

export interface SpotOddView {
  applySkin(skin: SpotOddSkin): void;
  render(snapshot: SpotOddSnapshot): void;
  focusIndex(index: number): void;
  destroy(): void;
}

const FALLBACK_TILES: readonly { label: string; bg: string }[] = [
  { label: "🐱", bg: "#FDA4AF" },
  { label: "🐻", bg: "#FDE047" },
  { label: "🐰", bg: "#93C5FD" },
  { label: "🐼", bg: "#A7F3D0" },
  { label: "🐥", bg: "#FDBA74" },
  { label: "🦊", bg: "#F9A8D4" },
];

const STYLE_ID = "h5g-spot-odd-style";

const CSS_TEXT = `
.h5so-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 68px 14px 22px;
  box-sizing: border-box;
  user-select: none;
  -webkit-user-select: none;
}
.h5so-meta {
  width: min(338px, calc(100vw - 28px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.h5so-pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(30, 27, 75, 0.84);
  border: 1px solid rgba(254, 240, 138, 0.45);
  color: #fef9c3;
  font-size: 12px;
  font-weight: 800;
}
.h5so-frame {
  width: min(338px, calc(100vw - 28px));
  aspect-ratio: 1 / 1;
  padding: 12px;
  box-sizing: border-box;
  border-radius: 24px;
  background: var(--so-board-bg, #fffbeb);
  border: 3px solid var(--so-accent, #facc15);
  box-shadow: 0 18px 36px rgba(30, 27, 75, 0.48);
  transition: box-shadow 0.14s ease;
}
.h5so-frame.h5so-hit-flash {
  box-shadow: 0 0 0 4px #4ade80, 0 18px 38px rgba(74, 222, 128, 0.45);
}
.h5so-grid {
  width: 100%;
  height: 100%;
  display: grid;
  gap: 6px;
}
.h5so-cell {
  border: 2px solid rgba(49, 46, 129, 0.16);
  border-radius: 12px;
  padding: 3px;
  background: #ffffff;
  overflow: hidden;
  cursor: pointer;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 8px rgba(30, 27, 75, 0.14);
  transition: transform 0.1s ease, border-color 0.12s ease;
}
.h5so-cell:active {
  transform: scale(0.93);
}
.h5so-cell:focus-visible {
  outline: 3px solid var(--so-primary, #ea580c);
  outline-offset: 2px;
  z-index: 4;
}
.h5so-cell.h5so-odd-hint {
  border-color: var(--so-odd-ring, #f97316);
}
.h5so-cell.h5so-wrong {
  border-color: #ef4444;
  background: #fee2e2;
  animation: h5so-shake 0.24s ease;
}
@keyframes h5so-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  75% { transform: translateX(5px); }
}
.h5so-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
  display: block;
  pointer-events: none;
}
.h5so-fb {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-size: 24px;
  pointer-events: none;
}
.h5so-hint {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: #fef9c3;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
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

function tileUrlsFromSkin(skin: SpotOddSkin): readonly string[] {
  return [
    skin.tile1Image,
    skin.tile2Image,
    skin.tile3Image,
    skin.tile4Image,
    skin.tile5Image,
    skin.tile6Image,
  ];
}

export function createSpotOddView(
  container: HTMLElement,
  initialSkin: SpotOddSkin,
  handlers: {
    readonly onPick: (index: number) => void;
  },
): SpotOddView {
  ensureStyles();

  let tileUrls = tileUrlsFromSkin(initialSkin);
  const brokenUrls = new Set<string>();
  let lastSnapshot: SpotOddSnapshot | null = null;

  const root = document.createElement("div");
  root.className = "h5so-root";

  const meta = document.createElement("div");
  meta.className = "h5so-meta";

  const roundPill = document.createElement("span");
  roundPill.className = "h5so-pill";
  roundPill.textContent = "第 1 关 · 3×3 方阵";

  const comboPill = document.createElement("span");
  comboPill.className = "h5so-pill";
  comboPill.textContent = "找出唯一不同的图标";

  meta.append(roundPill, comboPill);

  const frame = document.createElement("div");
  frame.className = "h5so-frame";

  const gridEl = document.createElement("div");
  gridEl.className = "h5so-grid";
  gridEl.setAttribute("role", "grid");
  gridEl.setAttribute("aria-label", "火眼金睛找不同方阵");

  frame.appendChild(gridEl);

  const hint = document.createElement("p");
  hint.className = "h5so-hint";
  hint.textContent = "每3连击额外 +5 分 · 点错 -5 分不停局";

  root.append(meta, frame, hint);
  container.innerHTML = "";
  container.appendChild(root);

  const onGridClick = (ev: MouseEvent): void => {
    if (!(ev.target instanceof Element)) return;
    const btn = ev.target.closest("button[data-so-index]");
    if (!(btn instanceof HTMLButtonElement)) return;
    const idx = Number(btn.dataset.soIndex);
    if (Number.isInteger(idx)) handlers.onPick(idx);
  };
  gridEl.addEventListener("click", onGridClick);

  interface SpotSlot {
    readonly btn: HTMLButtonElement;
    readonly img: HTMLImageElement;
    readonly fb: HTMLSpanElement;
    lastSrc: string;
  }

  const MAX_CELLS = 25;
  const slots: SpotSlot[] = [];
  const imgErrorCleanups: (() => void)[] = [];
  let destroyed = false;

  for (let idx = 0; idx < MAX_CELLS; idx += 1) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "h5so-cell";
    btn.dataset.soIndex = String(idx);
    btn.setAttribute("aria-label", `方格 ${idx + 1}`);
    btn.style.display = "none";

    const img = document.createElement("img");
    img.className = "h5so-img";
    img.alt = "";
    img.draggable = false;

    const fb = document.createElement("span");
    fb.className = "h5so-fb";
    fb.style.display = "none";

    const slot: SpotSlot = { btn, img, fb, lastSrc: "" };
    const onImgErr = (): void => {
      if (destroyed) return;
      if (slot.lastSrc) brokenUrls.add(slot.lastSrc);
      img.style.display = "none";
      fb.style.display = "grid";
    };
    img.addEventListener("error", onImgErr);
    imgErrorCleanups.push(() => img.removeEventListener("error", onImgErr));

    btn.append(img, fb);
    gridEl.appendChild(btn);
    slots.push(slot);
  }

  const render = (snapshot: SpotOddSnapshot): void => {
    if (destroyed) return;
    lastSnapshot = snapshot;
    roundPill.textContent = `第 ${snapshot.round} 关 · ${snapshot.gridSize}×${snapshot.gridSize} 方阵`;
    comboPill.textContent =
      snapshot.combo >= 2
        ? `火眼 ${snapshot.combo} 连击`
        : "找出唯一不同的图标";
    frame.classList.toggle("h5so-hit-flash", snapshot.hitFlash);

    gridEl.style.gridTemplateColumns = `repeat(${snapshot.gridSize}, 1fr)`;
    gridEl.style.gridTemplateRows = `repeat(${snapshot.gridSize}, 1fr)`;

    const activeCount = snapshot.cells.length;
    for (let idx = 0; idx < MAX_CELLS; idx += 1) {
      const slot = slots[idx]!;
      if (idx >= activeCount) {
        slot.btn.style.display = "none";
        slot.btn.disabled = true;
        slot.btn.setAttribute("aria-hidden", "true");
        continue;
      }

      const typeVal = snapshot.cells[idx] ?? 0;
      slot.btn.style.display = "grid";
      slot.btn.disabled = false;
      slot.btn.removeAttribute("aria-hidden");
      slot.btn.classList.toggle(
        "h5so-odd-hint",
        idx === snapshot.oddIndex && snapshot.round <= 2,
      );
      slot.btn.classList.toggle("h5so-wrong", snapshot.lastWrongIndex === idx);

      const url = tileUrls[typeVal] ?? "";
      const fbMeta = FALLBACK_TILES[typeVal % FALLBACK_TILES.length]!;
      slot.fb.style.background = fbMeta.bg;
      slot.fb.textContent = fbMeta.label;

      if (url && !brokenUrls.has(url)) {
        if (slot.lastSrc !== url) {
          slot.lastSrc = url;
          slot.img.src = url;
        }
        slot.img.style.display = "block";
        slot.fb.style.display = "none";
      } else {
        slot.img.style.display = "none";
        slot.fb.style.display = "grid";
      }
    }
  };

  const applySkin = (skin: SpotOddSkin): void => {
    tileUrls = tileUrlsFromSkin(skin);
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    root.style.setProperty("--so-primary", skin.themePrimary);
    root.style.setProperty("--so-accent", skin.accentColor);
    root.style.setProperty("--so-board-bg", skin.boardBg);
    root.style.setProperty("--so-odd-ring", skin.oddHighlightColor);
    if (!skin.bgImage) {
      root.style.background = `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    } else {
      root.style.background = "transparent";
    }
    if (lastSnapshot) render(lastSnapshot);
  };

  applySkin(initialSkin);

  return {
    applySkin,
    render,
    focusIndex(index: number): void {
      if (destroyed) return;
      const slot = slots[index];
      if (slot && !slot.btn.disabled) {
        slot.btn.focus();
      }
    },
    destroy(): void {
      destroyed = true;
      for (const cleanup of imgErrorCleanups) cleanup();
      gridEl.removeEventListener("click", onGridClick);
      root.remove();
    },
  };
}
