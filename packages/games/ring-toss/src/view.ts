import type { PrizeConfig } from "@h5-games/contract";
import type { RingTossState } from "./controller.js";
import type { RingTossSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-ring-toss-style";

const RING_TOSS_CSS = `
.h5g-rt-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 310px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 8px 6px 10px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--rt-bg-top), var(--rt-bg-bottom));
}
.h5g-rt-root.h5g-rt-transparent {
  background: transparent;
}
.h5g-rt-booth {
  width: 100%;
  max-width: 344px;
  padding: 12px 10px 14px;
  border-radius: 20px;
  background: linear-gradient(180deg, rgba(127, 29, 29, 0.86) 0%, rgba(69, 10, 10, 0.92) 100%);
  border: 2px solid var(--rt-booth-accent);
  box-shadow: 0 10px 26px rgba(24, 4, 4, 0.45);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.h5g-rt-slot {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  padding: 8px 4px 6px;
  border-radius: 14px;
  border: 1.5px solid rgba(250, 204, 21, 0.35);
  background: linear-gradient(180deg, rgba(185, 28, 28, 0.44) 0%, rgba(127, 29, 29, 0.72) 100%);
  cursor: pointer;
  color: #fef3c7;
  transition: transform 0.16s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.h5g-rt-slot:hover {
  transform: translateY(-2px);
  border-color: var(--rt-accent);
}
.h5g-rt-slot.h5g-rt-slot-hit {
  border-color: #fef08a;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.55), 0 0 18px rgba(250, 204, 21, 0.5);
  transform: scale(1.04);
}
.h5g-rt-thumb-wrap {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: rgba(255, 251, 235, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid rgba(254, 240, 138, 0.32);
}
.h5g-rt-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.h5g-rt-thumb-fallback {
  font-size: 22px;
  line-height: 1;
}
.h5g-rt-pedestal {
  width: 82%;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, #b45309, var(--rt-accent), #b45309);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
}
.h5g-rt-name {
  font-size: 11px;
  font-weight: 800;
  line-height: 1.15;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.h5g-rt-launch-zone {
  position: relative;
  width: 100%;
  height: 98px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.h5g-rt-ring-btn {
  position: relative;
  width: 112px;
  height: 76px;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease;
}
.h5g-rt-ring-btn:hover {
  transform: scale(1.06);
}
.h5g-rt-ring-img {
  width: 104px;
  height: 72px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.h5g-rt-ring-css {
  width: 92px;
  height: 46px;
  border-radius: 999px;
  border: 9px solid var(--rt-primary);
  box-shadow: inset 0 0 0 3px var(--rt-accent), 0 6px 14px rgba(0, 0, 0, 0.45);
  display: none;
}
.h5g-rt-ring-btn.h5g-rt-ring-fallback .h5g-rt-ring-css {
  display: block;
}
.h5g-rt-ring-btn.h5g-rt-ring-fallback .h5g-rt-ring-img {
  display: none;
}
.h5g-rt-ring-btn.h5g-rt-tossing {
  animation: h5g-rt-arc var(--rt-duration, 1300ms) cubic-bezier(0.22, 0.88, 0.32, 1) forwards;
}
.h5g-rt-ring-btn.h5g-rt-missed {
  animation: h5g-rt-arc-miss var(--rt-duration, 1300ms) cubic-bezier(0.22, 0.82, 0.34, 1) forwards;
}
@keyframes h5g-rt-arc {
  0% { transform: translate(0px, 0px) scale(1) rotateX(0deg); opacity: 1; }
  45% { transform: translate(calc(var(--rt-dx, 0px) * 0.55), calc(var(--rt-dy, -160px) - 56px)) scale(0.86) rotateX(48deg); opacity: 1; }
  85% { transform: translate(var(--rt-dx, 0px), var(--rt-dy, -160px)) scale(0.62) rotateX(62deg); opacity: 1; }
  100% { transform: translate(var(--rt-dx, 0px), calc(var(--rt-dy, -160px) + 6px)) scale(0.58) rotateX(66deg); opacity: 0.96; }
}
@keyframes h5g-rt-arc-miss {
  0% { transform: translate(0px, 0px) scale(1) rotate(0deg); opacity: 1; }
  45% { transform: translate(calc(var(--rt-dx, 0px) * 0.55), calc(var(--rt-dy, -160px) - 52px)) scale(0.86) rotate(-14deg); opacity: 1; }
  76% { transform: translate(calc(var(--rt-dx, 0px) + 18px), calc(var(--rt-dy, -160px) - 6px)) scale(0.64) rotate(22deg); opacity: 1; }
  100% { transform: translate(calc(var(--rt-dx, 0px) + 38px), calc(var(--rt-dy, -160px) + 28px)) scale(0.52) rotate(42deg); opacity: 0.55; }
}
.h5g-rt-tip {
  font-size: 11px;
  font-weight: 700;
  color: #fde68a;
  background: rgba(69, 10, 10, 0.72);
  padding: 2px 10px;
  border-radius: 999px;
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RING_TOSS_CSS;
  doc.head.appendChild(style);
}

function shortPrizeName(name: string): string {
  const clean = name.replace(/^[一二三四五六七八九十]+等奖\s*/, "").trim();
  return clean.length > 5 ? `${clean.slice(0, 5)}…` : clean;
}

export interface RingTossViewOptions {
  readonly container: HTMLElement;
  readonly prizes: readonly PrizeConfig[];
  readonly tossDurationMs: number;
  readonly initialSkin: RingTossSkinConfig;
  readonly initialState: RingTossState;
  readonly onToss: (aimIndex?: number) => void;
}

export interface RingTossView {
  applySkin(skin: RingTossSkinConfig): void;
  renderState(state: RingTossState): void;
  destroy(): void;
}

export function createRingTossView(options: RingTossViewOptions): RingTossView {
  const { container, tossDurationMs, onToss } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const displayPrizes = [...options.prizes];
  const cols = displayPrizes.length > 6 ? 4 : 3;
  const cleanups: Array<() => void> = [];

  const root = doc.createElement("div");
  root.className = "h5g-rt-root";
  root.style.setProperty("--rt-duration", `${tossDurationMs}ms`);

  const booth = doc.createElement("div");
  booth.className = "h5g-rt-booth";
  booth.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  booth.setAttribute("role", "group");
  booth.setAttribute("aria-label", "庙会奖品陈列台");

  const slotButtons: HTMLButtonElement[] = [];

  for (let i = 0; i < displayPrizes.length; i += 1) {
    const prize = displayPrizes[i]!;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-rt-slot";
    btn.setAttribute("aria-label", `套向 ${prize.name}`);

    const thumbWrap = doc.createElement("div");
    thumbWrap.className = "h5g-rt-thumb-wrap";

    const fallback = doc.createElement("span");
    fallback.className = "h5g-rt-thumb-fallback";
    fallback.textContent = prize.kind === "none" ? "🏮" : "🎁";
    fallback.style.display = "none";

    const img = doc.createElement("img");
    img.className = "h5g-rt-thumb";
    img.alt = prize.name;
    img.draggable = false;
    img.src = prize.imageUrl;
    const onImgErr = (): void => {
      img.style.display = "none";
      fallback.style.display = "inline";
    };
    img.addEventListener("error", onImgErr);
    cleanups.push(() => img.removeEventListener("error", onImgErr));

    thumbWrap.appendChild(img);
    thumbWrap.appendChild(fallback);

    const pedestal = doc.createElement("div");
    pedestal.className = "h5g-rt-pedestal";
    pedestal.setAttribute("aria-hidden", "true");

    const label = doc.createElement("span");
    label.className = "h5g-rt-name";
    label.textContent = shortPrizeName(prize.name);

    btn.appendChild(thumbWrap);
    btn.appendChild(pedestal);
    btn.appendChild(label);

    const slotIdx = i;
    const handleSlotClick = (): void => onToss(slotIdx);
    btn.addEventListener("click", handleSlotClick);
    cleanups.push(() => btn.removeEventListener("click", handleSlotClick));

    slotButtons.push(btn);
    booth.appendChild(btn);
  }

  const launchZone = doc.createElement("div");
  launchZone.className = "h5g-rt-launch-zone";

  const ringBtn = doc.createElement("button");
  ringBtn.type = "button";
  ringBtn.className = "h5g-rt-ring-btn";
  ringBtn.setAttribute("aria-label", "抛出套圈");

  const ringImg = doc.createElement("img");
  ringImg.className = "h5g-rt-ring-img";
  ringImg.alt = "";
  ringImg.draggable = false;
  const onRingImgErr = (): void => {
    ringBtn.classList.add("h5g-rt-ring-fallback");
  };
  ringImg.addEventListener("error", onRingImgErr);
  cleanups.push(() => ringImg.removeEventListener("error", onRingImgErr));

  const ringCss = doc.createElement("span");
  ringCss.className = "h5g-rt-ring-css";
  ringCss.setAttribute("aria-hidden", "true");

  ringBtn.appendChild(ringImg);
  ringBtn.appendChild(ringCss);

  const handleRingClick = (): void => onToss();
  ringBtn.addEventListener("click", handleRingClick);
  cleanups.push(() => ringBtn.removeEventListener("click", handleRingClick));

  const tip = doc.createElement("div");
  tip.className = "h5g-rt-tip";
  tip.textContent = "点击任意奖品或彩环即可抛圈";

  launchZone.appendChild(ringBtn);
  launchZone.appendChild(tip);

  root.appendChild(booth);
  root.appendChild(launchZone);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: RingTossSkinConfig): void => {
    root.style.setProperty("--rt-primary", skin.themePrimary);
    root.style.setProperty("--rt-accent", skin.accentColor);
    root.style.setProperty("--rt-bg-top", skin.themeBgTop);
    root.style.setProperty("--rt-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--rt-booth-accent", skin.boothAccent);
    root.classList.toggle("h5g-rt-transparent", skin.bgImage.trim().length > 0);

    if (skin.ringImage.trim().length > 0) {
      ringBtn.classList.remove("h5g-rt-ring-fallback");
      ringImg.src = skin.ringImage;
    } else {
      ringBtn.classList.add("h5g-rt-ring-fallback");
      ringImg.removeAttribute("src");
    }
  };

  const renderState = (state: RingTossState): void => {
    for (const btn of slotButtons) {
      btn.classList.remove("h5g-rt-slot-hit");
    }
    ringBtn.classList.remove("h5g-rt-tossing", "h5g-rt-missed");

    if (state.kind === "idle") {
      tip.textContent = "点击任意奖品或彩环即可抛圈";
      return;
    }
    if (state.kind === "requesting") {
      tip.textContent = "蓄力瞄准中...";
      return;
    }

    const col = state.targetIndex % cols;
    const row = Math.floor(state.targetIndex / cols);
    const colCenter = (cols - 1) / 2;
    const dx = Math.round((col - colCenter) * (cols > 3 ? 78 : 102));
    const dy = row === 0 ? -220 : -118;
    ringBtn.style.setProperty("--rt-dx", `${dx}px`);
    ringBtn.style.setProperty("--rt-dy", `${dy}px`);

    if (state.kind === "tossing") {
      // Force reflow so repeat tosses always restart CSS animation
      void ringBtn.offsetWidth;
      ringBtn.classList.add(
        state.outcome.kind === "win" ? "h5g-rt-tossing" : "h5g-rt-missed",
      );
      tip.textContent = "彩环飞出中...";
      return;
    }

    // revealed
    const hitBtn = slotButtons[state.targetIndex];
    if (hitBtn && state.outcome.kind === "win") {
      hitBtn.classList.add("h5g-rt-slot-hit");
      tip.textContent = "精准套中好礼！再次点击可继续抛环";
    } else {
      tip.textContent = "差一点点，点击彩环再来一圈！";
    }
  };

  applySkin(options.initialSkin);
  renderState(options.initialState);

  return {
    applySkin,
    renderState,
    destroy(): void {
      for (const cleanup of cleanups) {
        cleanup();
      }
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
