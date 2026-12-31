import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { CardRarity, LuckyCardPackState } from "./controller.js";
import type { LuckyCardPackSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-lucky-card-pack-style";
const TEAR_SWIPE_THRESHOLD_PX = 48;

const LUCKY_CARD_PACK_CSS = `
.h5g-lcp-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 318px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 10px 8px 10px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--lcp-bg-top), var(--lcp-bg-bottom));
}
.h5g-lcp-root.h5g-lcp-transparent {
  background: transparent;
}
.h5g-lcp-stage {
  position: relative;
  width: 100%;
  max-width: 310px;
  flex: 1;
  min-height: 256px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.h5g-lcp-pack-wrap {
  position: relative;
  width: 196px;
  height: 248px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.h5g-lcp-flare {
  position: absolute;
  top: 26px;
  left: 50%;
  width: 240px;
  height: 44px;
  transform: translateX(-50%) scaleX(0);
  border-radius: 999px;
  background: radial-gradient(ellipse at center, #ffffff 0%, var(--lcp-foil) 42%, transparent 74%);
  opacity: 0;
  pointer-events: none;
  z-index: 6;
  transition: transform 0.35s ease, opacity 0.35s ease;
}
.h5g-lcp-root.h5g-lcp-ripping .h5g-lcp-flare,
.h5g-lcp-root.h5g-lcp-revealed .h5g-lcp-flare {
  transform: translateX(-50%) scaleX(1.1);
  opacity: 0.92;
}
.h5g-lcp-body {
  position: relative;
  width: 184px;
  height: 236px;
  border-radius: 16px;
  border: 2px solid var(--lcp-foil);
  background: linear-gradient(135deg, #0c4a6e 0%, var(--lcp-primary) 42%, #312e81 100%);
  box-shadow: 0 14px 30px rgba(8, 27, 51, 0.58), 0 0 22px rgba(56, 189, 248, 0.28);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.3s ease;
}
.h5g-lcp-root.h5g-lcp-requesting .h5g-lcp-body {
  animation: h5g-lcp-pulse 0.45s ease-in-out infinite alternate;
}
@keyframes h5g-lcp-pulse {
  0% { transform: scale(1) rotate(-1.5deg); }
  100% { transform: scale(1.04) rotate(1.5deg); }
}
.h5g-lcp-pack-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.h5g-lcp-pack-fallback {
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #e0f2fe;
  font-weight: 900;
  text-align: center;
  padding: 16px;
}
.h5g-lcp-pack-wrap.h5g-lcp-fallback .h5g-lcp-pack-fallback {
  display: flex;
}
.h5g-lcp-pack-wrap.h5g-lcp-fallback .h5g-lcp-pack-img {
  display: none;
}
.h5g-lcp-star-emblem {
  font-size: 40px;
  line-height: 1;
  color: var(--lcp-accent);
  text-shadow: 0 0 16px rgba(250, 204, 21, 0.65);
}
.h5g-lcp-tear-strip {
  position: absolute;
  top: 0;
  left: -4px;
  right: -4px;
  height: 36px;
  border: none;
  border-bottom: 2px dashed rgba(255, 255, 255, 0.85);
  border-radius: 14px 14px 0 0;
  background: linear-gradient(90deg, rgba(14, 165, 233, 0.92), rgba(250, 204, 21, 0.85), rgba(56, 189, 248, 0.92));
  color: #082f49;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.6px;
  cursor: grab;
  touch-action: none;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform var(--lcp-duration, 680ms) cubic-bezier(0.22, 0.86, 0.32, 1), opacity 0.35s ease;
}
.h5g-lcp-root.h5g-lcp-ripping .h5g-lcp-tear-strip,
.h5g-lcp-root.h5g-lcp-revealed .h5g-lcp-tear-strip {
  transform: translate(118px, -42px) rotate(18deg);
  opacity: 0;
}
.h5g-lcp-card {
  position: absolute;
  width: 158px;
  min-height: 196px;
  padding: 12px 10px;
  box-sizing: border-box;
  border-radius: 14px;
  border: 2.5px solid var(--lcp-accent);
  background: linear-gradient(155deg, #0f172a 0%, #1e3a8a 48%, #0284c7 100%);
  box-shadow: 0 14px 28px rgba(0, 0, 0, 0.56);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  text-align: center;
  gap: 8px;
  color: #f8fafc;
  transform: translateY(38px) scale(0.76);
  opacity: 0;
  z-index: 4;
  pointer-events: none;
  transition: transform var(--lcp-duration, 680ms) cubic-bezier(0.2, 0.9, 0.28, 1), opacity 0.28s ease;
}
.h5g-lcp-root.h5g-lcp-ripping .h5g-lcp-card,
.h5g-lcp-root.h5g-lcp-revealed .h5g-lcp-card {
  transform: translateY(-28px) scale(1);
  opacity: 1;
}
.h5g-lcp-rarity {
  padding: 2px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 1px;
}
.h5g-lcp-rarity-SSR {
  background: linear-gradient(90deg, #facc15, #f97316);
  color: #451a03;
}
.h5g-lcp-rarity-SR {
  background: linear-gradient(90deg, #c084fc, #38bdf8);
  color: #0f172a;
}
.h5g-lcp-rarity-R {
  background: linear-gradient(90deg, #38bdf8, #2dd4bf);
  color: #082f49;
}
.h5g-lcp-rarity-N {
  background: rgba(148, 163, 184, 0.35);
  color: #e2e8f0;
}
.h5g-lcp-card-title {
  font-size: 14px;
  font-weight: 900;
  line-height: 1.3;
  color: #fef08a;
}
.h5g-lcp-card-sub {
  font-size: 11px;
  color: #bae6fd;
}
.h5g-lcp-tip {
  font-size: 11px;
  font-weight: 700;
  color: #e0f2fe;
  background: rgba(8, 27, 51, 0.84);
  border: 1px solid rgba(56, 189, 248, 0.4);
  padding: 3px 12px;
  border-radius: 999px;
  margin-top: 4px;
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LUCKY_CARD_PACK_CSS;
  doc.head.appendChild(style);
}

const RARITY_SUBTITLE: Readonly<Record<CardRarity, string>> = {
  SSR: "传说星耀卡",
  SR: "超稀有闪卡",
  R: "稀有星卡",
  N: "纪念能量卡",
};

export interface LuckyCardPackViewOptions {
  readonly container: HTMLElement;
  readonly ripDurationMs: number;
  readonly initialSkin: LuckyCardPackSkinConfig;
  readonly initialState: LuckyCardPackState;
  readonly onRip: () => void;
}

export interface LuckyCardPackView {
  applySkin(skin: LuckyCardPackSkinConfig): void;
  renderState(state: LuckyCardPackState): void;
  destroy(): void;
}

export function createLuckyCardPackView(
  options: LuckyCardPackViewOptions,
): LuckyCardPackView {
  const { container, ripDurationMs, onRip } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const cleanups: Array<() => void> = [];
  let swipeStartX: number | null = null;
  let swiped = false;

  const root = doc.createElement("div");
  root.className = "h5g-lcp-root";
  root.style.setProperty(
    "--lcp-duration",
    `${Math.min(820, Math.round(ripDurationMs * 0.65))}ms`,
  );

  const stage = doc.createElement("div");
  stage.className = "h5g-lcp-stage";

  const packWrap = doc.createElement("div");
  packWrap.className = "h5g-lcp-pack-wrap";
  packWrap.setAttribute("role", "button");
  packWrap.tabIndex = 0;
  packWrap.setAttribute("aria-label", "点击或滑动撕开星耀卡包");

  const flare = doc.createElement("div");
  flare.className = "h5g-lcp-flare";
  flare.setAttribute("aria-hidden", "true");

  const body = doc.createElement("div");
  body.className = "h5g-lcp-body";

  const packImg = doc.createElement("img");
  packImg.className = "h5g-lcp-pack-img";
  packImg.alt = "星耀全息卡包";
  packImg.draggable = false;
  const onImgErr = (): void => {
    packWrap.classList.add("h5g-lcp-fallback");
  };
  packImg.addEventListener("error", onImgErr);
  cleanups.push(() => packImg.removeEventListener("error", onImgErr));

  const packFallback = doc.createElement("div");
  packFallback.className = "h5g-lcp-pack-fallback";
  packFallback.setAttribute("aria-hidden", "true");
  const emblem = doc.createElement("span");
  emblem.className = "h5g-lcp-star-emblem";
  emblem.textContent = "✦";
  const fbText = doc.createElement("span");
  fbText.textContent = "STAR PACK";
  packFallback.appendChild(emblem);
  packFallback.appendChild(fbText);

  body.appendChild(packImg);
  body.appendChild(packFallback);

  const tearStrip = doc.createElement("button");
  tearStrip.type = "button";
  tearStrip.className = "h5g-lcp-tear-strip";
  tearStrip.textContent = "➜ 横向滑动撕开顶封";
  tearStrip.setAttribute("aria-label", "滑动或点击撕开卡包顶封");

  const card = doc.createElement("div");
  card.className = "h5g-lcp-card";
  card.setAttribute("aria-live", "polite");
  const rarityBadge = doc.createElement("span");
  rarityBadge.className = "h5g-lcp-rarity h5g-lcp-rarity-SSR";
  rarityBadge.textContent = "SSR";
  const cardTitle = doc.createElement("strong");
  cardTitle.className = "h5g-lcp-card-title";
  cardTitle.textContent = "星耀好礼";
  const cardSub = doc.createElement("span");
  cardSub.className = "h5g-lcp-card-sub";
  cardSub.textContent = "传说星耀卡";
  card.appendChild(rarityBadge);
  card.appendChild(cardTitle);
  card.appendChild(cardSub);

  const onStripPointerDown = (e: PointerEvent): void => {
    swipeStartX = e.clientX;
    swiped = false;
  };
  const onStripPointerMove = (e: PointerEvent): void => {
    if (swipeStartX === null || swiped) return;
    if (Math.abs(e.clientX - swipeStartX) >= TEAR_SWIPE_THRESHOLD_PX) {
      swiped = true;
      swipeStartX = null;
      onRip();
    }
  };
  const onStripPointerUp = (): void => {
    swipeStartX = null;
  };
  const onStripClick = (e: MouseEvent): void => {
    e.stopPropagation();
    if (!swiped) onRip();
    swiped = false;
  };

  tearStrip.addEventListener("pointerdown", onStripPointerDown);
  tearStrip.addEventListener("pointermove", onStripPointerMove);
  tearStrip.addEventListener("pointerup", onStripPointerUp);
  tearStrip.addEventListener("pointercancel", onStripPointerUp);
  tearStrip.addEventListener("click", onStripClick);
  cleanups.push(() => {
    tearStrip.removeEventListener("pointerdown", onStripPointerDown);
    tearStrip.removeEventListener("pointermove", onStripPointerMove);
    tearStrip.removeEventListener("pointerup", onStripPointerUp);
    tearStrip.removeEventListener("pointercancel", onStripPointerUp);
    tearStrip.removeEventListener("click", onStripClick);
  });

  const onPackClick = (): void => onRip();
  const onPackKey = (e: KeyboardEvent): void => {
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      onRip();
    }
  };
  packWrap.addEventListener("click", onPackClick);
  packWrap.addEventListener("keydown", onPackKey);
  cleanups.push(() => {
    packWrap.removeEventListener("click", onPackClick);
    packWrap.removeEventListener("keydown", onPackKey);
  });

  packWrap.appendChild(body);
  packWrap.appendChild(tearStrip);
  packWrap.appendChild(flare);
  packWrap.appendChild(card);
  stage.appendChild(packWrap);

  const tip = doc.createElement("div");
  tip.className = "h5g-lcp-tip";
  tip.textContent = "横向滑动顶封或点击卡包即可拆封";

  root.appendChild(stage);
  root.appendChild(tip);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: LuckyCardPackSkinConfig): void => {
    bindSkinCssVars(root, { ...skin });
    root.style.setProperty("--lcp-primary", skin.themePrimary);
    root.style.setProperty("--lcp-accent", skin.accentColor);
    root.style.setProperty("--lcp-bg-top", skin.themeBgTop);
    root.style.setProperty("--lcp-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--lcp-foil", skin.foilAccent);
    root.classList.toggle("h5g-lcp-transparent", skin.bgImage.trim().length > 0);

    if (skin.packImage.trim().length > 0) {
      packWrap.classList.remove("h5g-lcp-fallback");
      packImg.src = skin.packImage;
    } else {
      packWrap.classList.add("h5g-lcp-fallback");
      packImg.removeAttribute("src");
    }
  };

  const renderState = (state: LuckyCardPackState): void => {
    root.classList.remove("h5g-lcp-requesting", "h5g-lcp-ripping", "h5g-lcp-revealed");

    if (state.kind === "idle") {
      tip.textContent = "横向滑动顶封或点击卡包即可拆封";
      return;
    }
    if (state.kind === "requesting") {
      root.classList.add("h5g-lcp-requesting");
      tip.textContent = "星辉蓄能中，准备撕开卡包...";
      return;
    }

    rarityBadge.className = `h5g-lcp-rarity h5g-lcp-rarity-${state.rarity}`;
    rarityBadge.textContent = state.rarity;
    cardTitle.textContent = state.prizeLabel;
    cardSub.textContent = RARITY_SUBTITLE[state.rarity];

    if (state.kind === "ripping") {
      root.classList.add("h5g-lcp-ripping");
      tip.textContent = "撕开镭射封口，闪卡正在出包...";
    } else {
      root.classList.add("h5g-lcp-revealed");
      tip.textContent =
        state.outcome.kind === "win"
          ? `开出 ${state.rarity} 闪卡！点击可继续拆包`
          : "已拆封！点击卡包再来一包";
    }
  };

  applySkin(options.initialSkin);
  renderState(options.initialState);

  return {
    applySkin,
    renderState,
    destroy(): void {
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
