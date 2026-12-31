import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { WishTreeState } from "./controller.js";
import type { WishTreeSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-wish-tree-style";

const WISH_LABELS: readonly string[] = [
  "安康",
  "暴富",
  "上岸",
  "顺遂",
  "锦鲤",
  "良缘",
  "喜乐",
  "鸿运",
];

const RIBBON_LAYOUT: readonly { readonly left: string; readonly top: string; readonly sway: string }[] = [
  { left: "10%", top: "24%", sway: "-4deg" },
  { left: "24%", top: "14%", sway: "3deg" },
  { left: "39%", top: "28%", sway: "-3deg" },
  { left: "54%", top: "16%", sway: "4deg" },
  { left: "68%", top: "26%", sway: "-3.5deg" },
  { left: "82%", top: "18%", sway: "3deg" },
  { left: "28%", top: "48%", sway: "4.5deg" },
  { left: "60%", top: "50%", sway: "-4deg" },
];

const PETAL_SEEDS: readonly { readonly left: string; readonly delay: string; readonly dur: string; readonly size: string }[] = [
  { left: "8%", delay: "0s", dur: "3.4s", size: "10px" },
  { left: "19%", delay: "0.4s", dur: "3.8s", size: "12px" },
  { left: "31%", delay: "0.15s", dur: "3.1s", size: "9px" },
  { left: "44%", delay: "0.7s", dur: "3.6s", size: "11px" },
  { left: "57%", delay: "0.25s", dur: "3.3s", size: "12px" },
  { left: "69%", delay: "0.55s", dur: "3.9s", size: "10px" },
  { left: "81%", delay: "0.1s", dur: "3.2s", size: "11px" },
  { left: "92%", delay: "0.65s", dur: "3.5s", size: "9px" },
  { left: "14%", delay: "1.1s", dur: "3.6s", size: "10px" },
  { left: "50%", delay: "0.9s", dur: "3.0s", size: "13px" },
];

const WISH_TREE_CSS = `
.h5g-wt-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 318px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 8px 6px 10px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--wt-bg-top), var(--wt-bg-bottom));
}
.h5g-wt-root.h5g-wt-transparent {
  background: transparent;
}
.h5g-wt-canopy {
  position: relative;
  width: 100%;
  max-width: 344px;
  flex: 1;
  min-height: 248px;
  border-radius: 22px;
  overflow: hidden;
}
.h5g-wt-blossom-arc {
  position: absolute;
  top: -28px;
  left: -10%;
  width: 120%;
  height: 132px;
  border-radius: 0 0 50% 50%;
  background:
    radial-gradient(circle at 22% 58%, rgba(249, 168, 212, 0.52) 0 38px, transparent 39px),
    radial-gradient(circle at 52% 46%, rgba(244, 114, 182, 0.45) 0 48px, transparent 49px),
    radial-gradient(circle at 80% 60%, rgba(251, 207, 232, 0.5) 0 40px, transparent 41px),
    linear-gradient(180deg, rgba(131, 24, 67, 0.44), transparent);
  pointer-events: none;
}
.h5g-wt-branch {
  position: absolute;
  top: 46px;
  left: 6%;
  right: 6%;
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(88, 28, 36, 0.72), rgba(120, 53, 15, 0.85), rgba(88, 28, 36, 0.72));
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}
.h5g-wt-ribbon {
  position: absolute;
  width: 44px;
  height: 92px;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  transform-origin: top center;
  display: flex;
  flex-direction: column;
  align-items: center;
  animation: h5g-wt-sway 2.8s ease-in-out infinite alternate;
  transition: filter 0.2s ease, transform 0.2s ease;
}
.h5g-wt-ribbon:hover {
  filter: brightness(1.16);
}
.h5g-wt-ribbon-img {
  width: 42px;
  height: 86px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.h5g-wt-ribbon-css {
  display: none;
  width: 28px;
  height: 76px;
  border-radius: 4px 4px 2px 2px;
  background: linear-gradient(180deg, #b91c1c 0%, #dc2626 70%, #991b1b 100%);
  border: 1.5px solid var(--wt-accent);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.38);
  color: #fef08a;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.25;
  align-items: center;
  justify-content: center;
  writing-mode: vertical-rl;
  letter-spacing: 2px;
}
.h5g-wt-ribbon.h5g-wt-ribbon-fallback .h5g-wt-ribbon-css {
  display: flex;
}
.h5g-wt-ribbon.h5g-wt-ribbon-fallback .h5g-wt-ribbon-img {
  display: none;
}
.h5g-wt-ribbon.h5g-wt-ribbon-active {
  filter: drop-shadow(0 0 12px var(--wt-accent));
  animation: h5g-wt-shake 0.45s ease-in-out infinite alternate;
  z-index: 5;
}
.h5g-wt-ribbon.h5g-wt-ribbon-dim {
  opacity: 0.48;
}
.h5g-wt-ribbon-tag {
  position: absolute;
  bottom: 2px;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(127, 29, 29, 0.9);
  border: 1px solid rgba(250, 204, 21, 0.65);
  color: #fef08a;
  font-size: 9px;
  font-weight: 800;
  white-space: nowrap;
  pointer-events: none;
}
@keyframes h5g-wt-sway {
  0% { transform: rotate(calc(var(--wt-sway, 3deg) * -1)); }
  100% { transform: rotate(var(--wt-sway, 3deg)); }
}
@keyframes h5g-wt-shake {
  0% { transform: rotate(-10deg) scale(1.08); }
  100% { transform: rotate(10deg) scale(1.12); }
}
.h5g-wt-petals {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  opacity: 0;
  transition: opacity 0.25s ease;
  z-index: 6;
}
.h5g-wt-root.h5g-wt-shower .h5g-wt-petals {
  opacity: 1;
}
.h5g-wt-petal {
  position: absolute;
  top: -16px;
  border-radius: 80% 10% 80% 10%;
  background: var(--wt-petal);
  box-shadow: 0 0 6px rgba(249, 168, 212, 0.6);
  animation: h5g-wt-fall var(--wt-pdur, 3.2s) linear var(--wt-pdelay, 0s) infinite;
}
@keyframes h5g-wt-fall {
  0% { transform: translateY(-10px) translateX(0px) rotate(0deg); opacity: 0.95; }
  50% { transform: translateY(150px) translateX(18px) rotate(140deg); opacity: 0.9; }
  100% { transform: translateY(310px) translateX(-12px) rotate(280deg); opacity: 0.1; }
}
.h5g-wt-scroll-wrap {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%) scaleY(0);
  transform-origin: top center;
  width: 86%;
  max-width: 282px;
  z-index: 8;
  opacity: 0;
  pointer-events: none;
  transition: transform var(--wt-duration, 1200ms) cubic-bezier(0.22, 0.9, 0.3, 1), opacity 0.24s ease;
}
.h5g-wt-root.h5g-wt-show-scroll .h5g-wt-scroll-wrap {
  transform: translateX(-50%) scaleY(1);
  opacity: 1;
}
.h5g-wt-scroll-rod {
  height: 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, #92400e, var(--wt-accent), #92400e);
  border: 1px solid #fef08a;
}
.h5g-wt-scroll-body {
  background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
  border-left: 3px solid #d97706;
  border-right: 3px solid #d97706;
  padding: 10px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  box-shadow: 0 10px 24px rgba(46, 9, 26, 0.52);
}
.h5g-wt-scroll-badge {
  padding: 1px 10px;
  border-radius: 999px;
  background: #be123c;
  color: #fef08a;
  font-size: 10px;
  font-weight: 800;
}
.h5g-wt-scroll-prize {
  font-size: 15px;
  font-weight: 900;
  color: #7f1d1d;
  line-height: 1.25;
}
.h5g-wt-tip {
  font-size: 11px;
  font-weight: 700;
  color: #fce7f3;
  background: rgba(80, 7, 36, 0.8);
  border: 1px solid rgba(249, 168, 212, 0.35);
  padding: 3px 12px;
  border-radius: 999px;
  margin-top: 6px;
}
`;

function ensureStyle(doc: Document): void {
  if (typeof doc.getElementById !== "function" || !doc.head) return;
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = WISH_TREE_CSS;
  doc.head.appendChild(style);
}

export interface WishTreeViewOptions {
  readonly container: HTMLElement;
  readonly unfurlDurationMs: number;
  readonly initialSkin: WishTreeSkinConfig;
  readonly initialState: WishTreeState;
  readonly onWish: (ribbonIndex: number) => void;
}

export interface WishTreeView {
  applySkin(skin: WishTreeSkinConfig): void;
  renderState(state: WishTreeState): void;
  destroy(): void;
}

export function createWishTreeView(options: WishTreeViewOptions): WishTreeView {
  const { container, unfurlDurationMs, onWish } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const cleanups: Array<() => void> = [];

  const root = doc.createElement("div");
  root.className = "h5g-wt-root";
  root.style.setProperty("--wt-duration", `${Math.min(820, Math.round(unfurlDurationMs * 0.65))}ms`);

  const canopy = doc.createElement("div");
  canopy.className = "h5g-wt-canopy";
  canopy.setAttribute("role", "group");
  canopy.setAttribute("aria-label", "樱花许愿树祈福丝带");

  const blossomArc = doc.createElement("div");
  blossomArc.className = "h5g-wt-blossom-arc";
  blossomArc.setAttribute("aria-hidden", "true");
  canopy.appendChild(blossomArc);

  const branch = doc.createElement("div");
  branch.className = "h5g-wt-branch";
  branch.setAttribute("aria-hidden", "true");
  canopy.appendChild(branch);

  const ribbonButtons: HTMLButtonElement[] = [];
  const ribbonImgs: HTMLImageElement[] = [];

  for (let i = 0; i < RIBBON_LAYOUT.length; i += 1) {
    const layout = RIBBON_LAYOUT[i]!;
    const wishText = WISH_LABELS[i] ?? "祈福";
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-wt-ribbon";
    btn.style.left = layout.left;
    btn.style.top = layout.top;
    btn.style.setProperty("--wt-sway", layout.sway);
    btn.style.animationDelay = `${(i * 0.23).toFixed(2)}s`;
    btn.setAttribute("aria-label", `摇动「${wishText}」祈福丝带`);

    const img = doc.createElement("img");
    img.className = "h5g-wt-ribbon-img";
    img.alt = "";
    img.draggable = false;
    const onErr = (): void => {
      btn.classList.add("h5g-wt-ribbon-fallback");
    };
    img.addEventListener("error", onErr);
    cleanups.push(() => img.removeEventListener("error", onErr));

    const cssFallback = doc.createElement("span");
    cssFallback.className = "h5g-wt-ribbon-css";
    cssFallback.textContent = wishText;
    cssFallback.setAttribute("aria-hidden", "true");

    const tag = doc.createElement("span");
    tag.className = "h5g-wt-ribbon-tag";
    tag.textContent = wishText;
    tag.setAttribute("aria-hidden", "true");

    btn.appendChild(img);
    btn.appendChild(cssFallback);
    btn.appendChild(tag);

    const idx = i;
    const handleClick = (): void => onWish(idx);
    btn.addEventListener("click", handleClick);
    cleanups.push(() => btn.removeEventListener("click", handleClick));

    ribbonButtons.push(btn);
    ribbonImgs.push(img);
    canopy.appendChild(btn);
  }

  const petalsLayer = doc.createElement("div");
  petalsLayer.className = "h5g-wt-petals";
  petalsLayer.setAttribute("aria-hidden", "true");
  for (const seed of PETAL_SEEDS) {
    const petal = doc.createElement("span");
    petal.className = "h5g-wt-petal";
    petal.style.left = seed.left;
    petal.style.width = seed.size;
    petal.style.height = seed.size;
    petal.style.setProperty("--wt-pdelay", seed.delay);
    petal.style.setProperty("--wt-pdur", seed.dur);
    petalsLayer.appendChild(petal);
  }
  canopy.appendChild(petalsLayer);

  const scrollWrap = doc.createElement("div");
  scrollWrap.className = "h5g-wt-scroll-wrap";
  scrollWrap.setAttribute("aria-live", "polite");

  const rodTop = doc.createElement("div");
  rodTop.className = "h5g-wt-scroll-rod";
  const scrollBody = doc.createElement("div");
  scrollBody.className = "h5g-wt-scroll-body";
  const scrollBadge = doc.createElement("span");
  scrollBadge.className = "h5g-wt-scroll-badge";
  scrollBadge.textContent = "祈福灵签";
  const scrollPrize = doc.createElement("strong");
  scrollPrize.className = "h5g-wt-scroll-prize";
  scrollPrize.textContent = "静候佳音";
  scrollBody.appendChild(scrollBadge);
  scrollBody.appendChild(scrollPrize);
  const rodBottom = doc.createElement("div");
  rodBottom.className = "h5g-wt-scroll-rod";

  scrollWrap.appendChild(rodTop);
  scrollWrap.appendChild(scrollBody);
  scrollWrap.appendChild(rodBottom);
  canopy.appendChild(scrollWrap);

  const tip = doc.createElement("div");
  tip.className = "h5g-wt-tip";
  tip.textContent = "点击任意祈福丝带摇落花瓣解签";

  root.appendChild(canopy);
  root.appendChild(tip);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: WishTreeSkinConfig): void => {
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
      petalColor: skin.petalColor,
    });
    root.style.setProperty("--wt-primary", skin.themePrimary);
    root.style.setProperty("--wt-accent", skin.accentColor);
    root.style.setProperty("--wt-bg-top", skin.themeBgTop);
    root.style.setProperty("--wt-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--wt-petal", skin.petalColor);
    root.classList.toggle("h5g-wt-transparent", skin.bgImage.trim().length > 0);

    for (let i = 0; i < ribbonButtons.length; i += 1) {
      const btn = ribbonButtons[i]!;
      const img = ribbonImgs[i]!;
      if (skin.ribbonImage.trim().length > 0) {
        btn.classList.remove("h5g-wt-ribbon-fallback");
        img.src = skin.ribbonImage;
      } else {
        btn.classList.add("h5g-wt-ribbon-fallback");
        img.removeAttribute("src");
      }
    }
  };

  const renderState = (state: WishTreeState): void => {
    root.classList.remove("h5g-wt-shower", "h5g-wt-show-scroll");
    for (const btn of ribbonButtons) {
      btn.classList.remove("h5g-wt-ribbon-active", "h5g-wt-ribbon-dim");
    }

    if (state.kind === "idle") {
      tip.textContent = "点击任意祈福丝带摇落花瓣解签";
      return;
    }

    const activeBtn = ribbonButtons[state.selectedRibbon];
    for (let i = 0; i < ribbonButtons.length; i += 1) {
      if (i === state.selectedRibbon) {
        activeBtn?.classList.add("h5g-wt-ribbon-active");
      } else {
        ribbonButtons[i]?.classList.add("h5g-wt-ribbon-dim");
      }
    }

    if (state.kind === "requesting") {
      root.classList.add("h5g-wt-shower");
      tip.textContent = "轻摇许愿树，静待祈福签降临...";
      return;
    }

    scrollBadge.textContent = state.outcome.kind === "win" ? "上上签 · 福泽临门" : "平安签 · 福气蓄满";
    scrollPrize.textContent = state.prizeLabel;
    root.classList.add("h5g-wt-shower", "h5g-wt-show-scroll");

    if (state.kind === "unfurling") {
      tip.textContent = "樱花纷飞，金色祈福签正在展开...";
    } else {
      tip.textContent =
        state.outcome.kind === "win"
          ? "祈福灵验！再次点击丝带可继续许愿"
          : "福气已积攒，点击任意丝带再摇一次";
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
