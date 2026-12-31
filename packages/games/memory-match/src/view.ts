import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { MemoryMatchSnapshot } from "./controller.js";
import type { MemoryMatchSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-memory-match-style";
const FALLBACK_GLYPHS = ["🐰", "🐥", "🐼", "🐱", "⭐", "🦊", "🎁", "🧧"] as const;

const MEMORY_MATCH_CSS = `
.h5g-mm-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10px 10px 12px;
  box-sizing: border-box;
  gap: 8px;
  user-select: none;
  background: linear-gradient(180deg, var(--mm-bg-top), var(--mm-bg-bottom));
}
.h5g-mm-root.h5g-mm-transparent {
  background: transparent;
}
.h5g-mm-banner {
  padding: 4px 14px;
  border-radius: 999px;
  background: rgba(4, 47, 46, 0.88);
  border: 1px solid var(--mm-accent);
  color: #fef08a;
  font-size: 12px;
  font-weight: 800;
}
.h5g-mm-grid {
  width: 100%;
  max-width: 344px;
  aspect-ratio: 1 / 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  padding: 10px;
  border-radius: 20px;
  background: rgba(4, 47, 46, 0.82);
  border: 2px solid var(--mm-card-accent);
  box-shadow: 0 10px 26px rgba(2, 24, 24, 0.45);
}
.h5g-mm-card {
  position: relative;
  border: none;
  padding: 0;
  background: transparent;
  perspective: 600px;
  cursor: pointer;
}
.h5g-mm-card-inner {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 0.28s cubic-bezier(0.22, 0.85, 0.35, 1);
  border-radius: 12px;
}
.h5g-mm-card.h5g-mm-open .h5g-mm-card-inner {
  transform: rotateY(180deg);
}
.h5g-mm-face {
  position: absolute;
  inset: 0;
  border-radius: 12px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.h5g-mm-back {
  background: linear-gradient(145deg, var(--mm-primary), #134e4a);
  border: 2px solid var(--mm-card-accent);
}
.h5g-mm-back-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.h5g-mm-back-glyph {
  font-size: 20px;
  color: var(--mm-accent);
  display: none;
}
.h5g-mm-back.h5g-mm-img-fallback .h5g-mm-back-img { display: none; }
.h5g-mm-back.h5g-mm-img-fallback .h5g-mm-back-glyph { display: inline; }
.h5g-mm-front {
  transform: rotateY(180deg);
  background: #fffbeb;
  border: 2px solid var(--mm-accent);
  padding: 4px;
  box-sizing: border-box;
}
.h5g-mm-card.h5g-mm-matched .h5g-mm-front {
  border-color: #4ade80;
  box-shadow: 0 0 12px rgba(74, 222, 128, 0.5);
}
.h5g-mm-tile-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
  display: block;
}
.h5g-mm-tile-glyph {
  font-size: 26px;
  line-height: 1;
  display: none;
}
.h5g-mm-front.h5g-mm-img-fallback .h5g-mm-tile-img { display: none; }
.h5g-mm-front.h5g-mm-img-fallback .h5g-mm-tile-glyph { display: inline; }
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = MEMORY_MATCH_CSS;
  doc.head.appendChild(style);
}

export interface MemoryMatchViewOptions {
  readonly container: HTMLElement;
  readonly initialSkin: MemoryMatchSkinConfig;
  readonly initialState: MemoryMatchSnapshot;
  readonly onFlip: (index: number) => void;
}

export interface MemoryMatchView {
  applySkin(skin: MemoryMatchSkinConfig): void;
  renderState(snapshot: MemoryMatchSnapshot): void;
  destroy(): void;
}

export function createMemoryMatchView(
  options: MemoryMatchViewOptions,
): MemoryMatchView {
  const { container, onFlip } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  let currentSkin = options.initialSkin;
  let currentSnap = options.initialState;
  const cleanups: Array<() => void> = [];

  const root = doc.createElement("div");
  root.className = "h5g-mm-root";

  const banner = doc.createElement("div");
  banner.className = "h5g-mm-banner";
  banner.textContent = "开局速记牌面，翻开两张相同卡牌消除得分";

  const grid = doc.createElement("div");
  grid.className = "h5g-mm-grid";
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", "4×4 记忆翻牌棋盘");

  interface CardNode {
    readonly btn: HTMLButtonElement;
    readonly backFace: HTMLDivElement;
    readonly backImg: HTMLImageElement;
    readonly frontFace: HTMLDivElement;
    readonly tileImg: HTMLImageElement;
    readonly tileGlyph: HTMLSpanElement;
    lastSrc: string;
    lastBackSrc: string;
  }

  const cardNodes: CardNode[] = [];
  for (let i = 0; i < 16; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-mm-card";
    btn.setAttribute("aria-label", `第 ${i + 1} 张卡牌`);

    const inner = doc.createElement("div");
    inner.className = "h5g-mm-card-inner";

    const backFace = doc.createElement("div");
    backFace.className = "h5g-mm-face h5g-mm-back";
    const backImg = doc.createElement("img");
    backImg.className = "h5g-mm-back-img";
    backImg.alt = "";
    backImg.draggable = false;
    const onBackErr = (): void => {
      backFace.classList.add("h5g-mm-img-fallback");
    };
    backImg.addEventListener("error", onBackErr);
    cleanups.push(() => backImg.removeEventListener("error", onBackErr));
    const backGlyph = doc.createElement("span");
    backGlyph.className = "h5g-mm-back-glyph";
    backGlyph.textContent = "✦";
    backFace.appendChild(backImg);
    backFace.appendChild(backGlyph);

    const frontFace = doc.createElement("div");
    frontFace.className = "h5g-mm-face h5g-mm-front";
    const tileImg = doc.createElement("img");
    tileImg.className = "h5g-mm-tile-img";
    tileImg.alt = "";
    tileImg.draggable = false;
    const onTileErr = (): void => {
      frontFace.classList.add("h5g-mm-img-fallback");
    };
    tileImg.addEventListener("error", onTileErr);
    cleanups.push(() => tileImg.removeEventListener("error", onTileErr));
    const tileGlyph = doc.createElement("span");
    tileGlyph.className = "h5g-mm-tile-glyph";
    frontFace.appendChild(tileImg);
    frontFace.appendChild(tileGlyph);

    inner.appendChild(backFace);
    inner.appendChild(frontFace);
    btn.appendChild(inner);

    const idx = i;
    const onClick = (): void => onFlip(idx);
    btn.addEventListener("click", onClick);
    cleanups.push(() => btn.removeEventListener("click", onClick));

    grid.appendChild(btn);
    cardNodes.push({
      btn,
      backFace,
      backImg,
      frontFace,
      tileImg,
      tileGlyph,
      lastSrc: "",
      lastBackSrc: "",
    });
  }

  root.appendChild(banner);
  root.appendChild(grid);
  container.textContent = "";
  container.appendChild(root);

  const syncVisuals = (): void => {
    bindSkinCssVars(root, {
      themePrimary: currentSkin.themePrimary,
      accentColor: currentSkin.accentColor,
      themeBgTop: currentSkin.themeBgTop,
      themeBgBottom: currentSkin.themeBgBottom,
    });
    root.style.setProperty("--mm-primary", currentSkin.themePrimary);
    root.style.setProperty("--mm-accent", currentSkin.accentColor);
    root.style.setProperty("--mm-bg-top", currentSkin.themeBgTop);
    root.style.setProperty("--mm-bg-bottom", currentSkin.themeBgBottom);
    root.style.setProperty("--mm-card-accent", currentSkin.cardAccent);
    root.classList.toggle(
      "h5g-mm-transparent",
      currentSkin.bgImage.trim().length > 0,
    );

    if (currentSnap.peeking) {
      banner.textContent = "快速记忆牌面位置...";
    } else if (currentSnap.clears > 0) {
      banner.textContent = `已通关 ${currentSnap.clears} 轮 · 继续连消冲榜！`;
    } else {
      banner.textContent = "翻开两张相同图标消除 · 连消加分";
    }

    const backUrl = currentSkin.cardBackImage.trim();
    for (let i = 0; i < cardNodes.length; i += 1) {
      const node = cardNodes[i]!;
      const card = currentSnap.cards[i];
      if (!card) continue;

      const isOpen = currentSnap.peeking || card.flipped || card.matched;
      node.btn.classList.toggle("h5g-mm-open", isOpen);
      node.btn.classList.toggle("h5g-mm-matched", card.matched);
      node.btn.disabled = currentSnap.status !== "running" || currentSnap.peeking || card.matched;

      if (node.lastBackSrc !== backUrl) {
        node.lastBackSrc = backUrl;
        if (backUrl.length > 0) {
          node.backFace.classList.remove("h5g-mm-img-fallback");
          node.backImg.src = backUrl;
        } else {
          node.backFace.classList.add("h5g-mm-img-fallback");
          node.backImg.removeAttribute("src");
        }
      }

      const tileUrl = currentSkin.tileImages[card.pairId % 8] ?? "";
      node.tileGlyph.textContent = FALLBACK_GLYPHS[card.pairId % 8] ?? "★";
      if (node.lastSrc !== tileUrl) {
        node.lastSrc = tileUrl;
        if (tileUrl.length > 0) {
          node.frontFace.classList.remove("h5g-mm-img-fallback");
          node.tileImg.src = tileUrl;
        } else {
          node.frontFace.classList.add("h5g-mm-img-fallback");
          node.tileImg.removeAttribute("src");
        }
      }
    }
  };

  syncVisuals();

  return {
    applySkin(skin: MemoryMatchSkinConfig): void {
      currentSkin = skin;
      syncVisuals();
    },
    renderState(snapshot: MemoryMatchSnapshot): void {
      currentSnap = snapshot;
      syncVisuals();
    },
    destroy(): void {
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
