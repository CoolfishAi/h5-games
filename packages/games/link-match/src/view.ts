import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { CellPos, LinkMatchSnapshot } from "./controller.js";
import type { LinkMatchSkin } from "./manifest.js";

export interface LinkMatchView {
  applySkin(skin: LinkMatchSkin): void;
  render(snapshot: LinkMatchSnapshot): void;
  focusCell(r: number, c: number): void;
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

const STYLE_ID = "h5g-link-match-style";

const CSS_TEXT = `
.h5lm-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 66px 10px 20px;
  box-sizing: border-box;
  user-select: none;
  -webkit-user-select: none;
}
.h5lm-status-bar {
  width: min(344px, calc(100vw - 24px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.h5lm-pill {
  padding: 4px 11px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.85);
  border: 1px solid rgba(255, 247, 237, 0.35);
  color: #fff7ed;
  font-size: 12px;
  font-weight: 800;
}
.h5lm-stage-box {
  position: relative;
  width: min(348px, calc(100vw - 20px));
  aspect-ratio: 1 / 1;
  border-radius: 22px;
  background: var(--lm-board-bg, #fff7ed);
  border: 3px solid var(--lm-accent, #f472b6);
  box-shadow: 0 18px 34px rgba(19, 78, 74, 0.38);
  padding: 12.5%;
  box-sizing: border-box;
}
.h5lm-grid {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: repeat(6, 1fr);
  gap: 4px;
}
.h5lm-cell {
  position: relative;
  border: 2px solid rgba(13, 148, 136, 0.22);
  border-radius: 10px;
  padding: 2px;
  background: #ffffff;
  overflow: hidden;
  cursor: pointer;
  display: grid;
  place-items: center;
  box-shadow: 0 3px 6px rgba(19, 78, 74, 0.16);
  transition: transform 0.1s ease, border-color 0.12s ease, box-shadow 0.12s ease;
}
.h5lm-cell:active {
  transform: scale(0.93);
}
.h5lm-cell:focus-visible {
  outline: 3px solid var(--lm-line, #f43f5e);
  outline-offset: 2px;
  z-index: 4;
}
.h5lm-cell.h5lm-selected {
  border-color: var(--lm-line, #f43f5e);
  box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.42), 0 6px 12px rgba(244, 63, 94, 0.26);
  transform: scale(1.06);
  z-index: 3;
}
.h5lm-cell-empty {
  pointer-events: none;
  border-radius: 10px;
}
.h5lm-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 7px;
  display: block;
  pointer-events: none;
}
.h5lm-fb {
  width: 100%;
  height: 100%;
  border-radius: 7px;
  display: grid;
  place-items: center;
  font-size: 20px;
  pointer-events: none;
}
.h5lm-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 4;
}
.h5lm-hint {
  margin: 0;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.82);
  border: 1px solid rgba(255, 247, 237, 0.35);
  font-size: 12px;
  font-weight: 700;
  color: #fff7ed;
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

function tileUrlsFromSkin(skin: LinkMatchSkin): readonly string[] {
  return [
    skin.tile1Image,
    skin.tile2Image,
    skin.tile3Image,
    skin.tile4Image,
    skin.tile5Image,
    skin.tile6Image,
  ];
}

export function createLinkMatchView(
  container: HTMLElement,
  initialSkin: LinkMatchSkin,
  handlers: {
    readonly onSelect: (r: number, c: number) => void;
  },
): LinkMatchView {
  ensureStyles();

  let currentSkin = initialSkin;
  let tileUrls = tileUrlsFromSkin(initialSkin);
  const brokenUrls = new Set<string>();
  let lastSnapshot: LinkMatchSnapshot | null = null;

  const root = document.createElement("div");
  root.className = "h5lm-root";

  const statusBar = document.createElement("div");
  statusBar.className = "h5lm-status-bar";

  const remainPill = document.createElement("span");
  remainPill.className = "h5lm-pill";
  remainPill.textContent = "剩余 18 对 · 清盘 0 轮";

  const rulePill = document.createElement("span");
  rulePill.className = "h5lm-pill";
  rulePill.textContent = "≤2 折即可消除";

  statusBar.append(remainPill, rulePill);

  const stageBox = document.createElement("div");
  stageBox.className = "h5lm-stage-box";

  const gridEl = document.createElement("div");
  gridEl.className = "h5lm-grid";
  gridEl.setAttribute("role", "grid");
  gridEl.setAttribute("aria-label", "6×6 萌宠连连看棋盘");

  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "h5lm-svg");
  svg.setAttribute("viewBox", "0 0 800 800");
  svg.setAttribute("aria-hidden", "true");

  const polyline = document.createElementNS(svgNs, "polyline");
  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke-width", "12");
  polyline.setAttribute("stroke-linecap", "round");
  polyline.setAttribute("stroke-linejoin", "round");
  svg.appendChild(polyline);

  stageBox.append(gridEl, svg);

  const hint = document.createElement("p");
  hint.className = "h5lm-hint";
  hint.textContent = "轻点两张相同萌宠连线消除 · 死局自动洗牌";

  root.append(statusBar, stageBox, hint);
  container.innerHTML = "";
  container.appendChild(root);

  const onGridClick = (ev: MouseEvent): void => {
    const target = ev.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest("button[data-lm-r]");
    if (!(btn instanceof HTMLButtonElement)) return;
    const r = Number(btn.dataset.lmR);
    const c = Number(btn.dataset.lmC);
    if (Number.isInteger(r) && Number.isInteger(c)) {
      handlers.onSelect(r, c);
    }
  };
  gridEl.addEventListener("click", onGridClick);

  const formatPathPoints = (path: readonly CellPos[] | null): string => {
    if (!path || path.length < 2) return "";
    // Map board coord (-1..6) -> padded cell center in 8x8 viewBox (0..800)
    return path
      .map((pt) => `${(pt.c + 1) * 100 + 50},${(pt.r + 1) * 100 + 50}`)
      .join(" ");
  };

  interface TileSlot {
    readonly btn: HTMLButtonElement;
    readonly img: HTMLImageElement;
    readonly fb: HTMLSpanElement;
    lastSrc: string;
    lastType: number | null;
  }

  const slots: TileSlot[] = [];
  const imgErrorCleanups: (() => void)[] = [];
  let destroyed = false;
  for (let r = 0; r < 6; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "h5lm-cell";
      btn.dataset.lmR = String(r);
      btn.dataset.lmC = String(c);

      const img = document.createElement("img");
      img.className = "h5lm-img";
      img.alt = "";
      img.draggable = false;

      const fb = document.createElement("span");
      fb.className = "h5lm-fb";
      fb.style.display = "none";

      const slot: TileSlot = { btn, img, fb, lastSrc: "", lastType: null };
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
  }

  const render = (snapshot: LinkMatchSnapshot): void => {
    lastSnapshot = snapshot;
    const pairsLeft = Math.ceil(snapshot.remainingTiles / 2);
    remainPill.textContent = `剩余 ${pairsLeft} 对 · 清盘 ${snapshot.clears} 轮`;

    polyline.setAttribute("stroke", currentSkin.lineColor);
    const pts = formatPathPoints(snapshot.activePath);
    if (pts) {
      polyline.setAttribute("points", pts);
      polyline.style.display = "block";
    } else {
      polyline.removeAttribute("points");
      polyline.style.display = "none";
    }

    for (let r = 0; r < 6; r += 1) {
      for (let c = 0; c < 6; c += 1) {
        const slot = slots[r * 6 + c]!;
        const typeVal = snapshot.grid[r]?.[c] ?? null;
        if (typeVal === null) {
          slot.btn.style.visibility = "hidden";
          slot.btn.style.pointerEvents = "none";
          slot.btn.disabled = true;
          slot.btn.classList.remove("h5lm-selected");
          slot.btn.setAttribute("aria-hidden", "true");
          slot.lastType = null;
          continue;
        }

        slot.btn.style.visibility = "visible";
        slot.btn.style.pointerEvents = "auto";
        slot.btn.disabled = false;
        slot.btn.removeAttribute("aria-hidden");

        const isSel =
          snapshot.selected !== null &&
          snapshot.selected.r === r &&
          snapshot.selected.c === c;
        slot.btn.classList.toggle("h5lm-selected", isSel);
        slot.btn.setAttribute(
          "aria-label",
          `第 ${r + 1} 行第 ${c + 1} 列萌宠 ${typeVal + 1}`,
        );
        slot.btn.setAttribute("aria-pressed", isSel ? "true" : "false");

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
        slot.lastType = typeVal;
      }
    }
  };

  const applySkin = (skin: LinkMatchSkin): void => {
    currentSkin = skin;
    tileUrls = tileUrlsFromSkin(skin);
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    root.style.setProperty("--lm-primary", skin.themePrimary);
    root.style.setProperty("--lm-accent", skin.accentColor);
    root.style.setProperty("--lm-board-bg", skin.boardBg);
    root.style.setProperty("--lm-line", skin.lineColor);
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
    focusCell(r: number, c: number): void {
      if (destroyed) return;
      const slot = slots[r * 6 + c];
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
