import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  FESTIVE_RIDDLES,
  LANTERN_FEEDBACK_TEXT,
  type LanternRiddleState,
} from "./controller.js";
import type { LanternRiddleSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-lantern-riddle-style";

const LANTERN_RIDDLE_CSS = `
.h5g-lr-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 330px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px 10px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--lr-bg-top), var(--lr-bg-bottom));
}
.h5g-lr-root.h5g-lr-transparent {
  background: transparent;
}
.h5g-lr-lantern-zone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}
.h5g-lr-rope {
  width: 3px;
  height: 18px;
  background: linear-gradient(180deg, #b45309, var(--lr-accent));
  border-radius: 999px;
}
.h5g-lr-sway {
  position: relative;
  transform-origin: top center;
  animation: h5g-lr-sway 3.6s ease-in-out infinite;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.h5g-lr-sway.h5g-lr-lit {
  animation: h5g-lr-ignite var(--lr-duration, 1100ms) ease-out forwards;
}
@keyframes h5g-lr-sway {
  0%, 100% { transform: rotate(-3.5deg); }
  50% { transform: rotate(3.5deg); }
}
@keyframes h5g-lr-ignite {
  0% { transform: rotate(-2deg) scale(1); }
  35% { transform: rotate(2deg) scale(1.08); }
  70% { transform: rotate(-1deg) scale(1.04); }
  100% { transform: rotate(0deg) scale(1.05); }
}
.h5g-lr-halo {
  position: absolute;
  top: 6px;
  left: 50%;
  transform: translateX(-50%) scale(0.88);
  width: 186px;
  height: 186px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--lr-glow) 0%, rgba(250, 204, 21, 0.35) 45%, rgba(250, 204, 21, 0) 74%);
  opacity: 0.28;
  transition: opacity 0.35s ease, transform 0.35s ease;
  pointer-events: none;
}
.h5g-lr-lit .h5g-lr-halo,
.h5g-lr-revealed .h5g-lr-halo {
  opacity: 0.92;
  transform: translateX(-50%) scale(1.22);
}
.h5g-lr-lantern-btn {
  position: relative;
  z-index: 2;
  border: none;
  background: transparent;
  padding: 0;
  width: 146px;
  height: 164px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.h5g-lr-lantern-img {
  width: 144px;
  height: 160px;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 8px 18px rgba(38, 6, 6, 0.55));
}
.h5g-lr-lantern-fallback {
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.h5g-lr-lantern-btn.h5g-lr-fallback .h5g-lr-lantern-img {
  display: none;
}
.h5g-lr-lantern-btn.h5g-lr-fallback .h5g-lr-lantern-fallback {
  display: flex;
}
.h5g-lr-cap {
  width: 58px;
  height: 12px;
  border-radius: 4px;
  background: linear-gradient(90deg, #b45309, var(--lr-accent), #b45309);
}
.h5g-lr-body {
  width: 112px;
  height: 98px;
  border-radius: 46% 46% 44% 44%;
  background: radial-gradient(circle at 50% 42%, var(--lr-glow) 0%, var(--lr-primary) 64%, #7f1d1d 100%);
  border: 2.5px solid var(--lr-accent);
  box-shadow: inset 0 0 18px rgba(254, 240, 138, 0.55), 0 8px 20px rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fef9c3;
  font-size: 32px;
  font-weight: 900;
}
.h5g-lr-tassel {
  width: 10px;
  height: 28px;
  border-radius: 0 0 999px 999px;
  background: linear-gradient(180deg, var(--lr-accent), var(--lr-primary));
}
.h5g-lr-riddle-card {
  width: 100%;
  max-width: 342px;
  padding: 12px 12px 10px;
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(127, 29, 29, 0.9) 0%, rgba(69, 10, 10, 0.94) 100%);
  border: 2px solid var(--lr-accent);
  box-shadow: 0 10px 24px rgba(20, 4, 4, 0.48);
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
}
.h5g-lr-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.h5g-lr-badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(250, 204, 21, 0.22);
  border: 1px solid var(--lr-accent);
  color: #fef08a;
  font-size: 11px;
  font-weight: 800;
}
.h5g-lr-hint {
  font-size: 11px;
  color: #fde68a;
  font-weight: 700;
}
.h5g-lr-prompt {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  font-weight: 800;
  color: #fffbeb;
  text-align: center;
}
.h5g-lr-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.h5g-lr-plaque {
  height: 44px;
  border-radius: 12px;
  border: 1.5px solid rgba(250, 204, 21, 0.65);
  background: linear-gradient(180deg, #b91c1c 0%, #7f1d1d 100%);
  color: #fef9c3;
  font-size: 14px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
  transition: transform 0.14s ease, border-color 0.2s ease, background 0.2s ease;
}
.h5g-lr-plaque:hover {
  transform: translateY(-2px);
  border-color: #fef08a;
}
.h5g-lr-plaque.h5g-lr-selected {
  background: linear-gradient(180deg, #facc15 0%, #f59e0b 100%);
  color: #5c1010;
  border-color: #fef9c3;
  box-shadow: 0 0 16px rgba(253, 224, 71, 0.62);
}
.h5g-lr-feedback {
  text-align: center;
  font-size: 12px;
  font-weight: 800;
  color: #fde047;
  min-height: 18px;
}
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LANTERN_RIDDLE_CSS;
  doc.head.appendChild(style);
}

export interface LanternRiddleViewOptions {
  readonly container: HTMLElement;
  readonly revealDurationMs: number;
  readonly initialSkin: LanternRiddleSkinConfig;
  readonly initialState: LanternRiddleState;
  readonly onPick: (optionIndex?: number) => void;
}

export interface LanternRiddleView {
  applySkin(skin: LanternRiddleSkinConfig): void;
  renderState(state: LanternRiddleState): void;
  destroy(): void;
}

export function createLanternRiddleView(
  options: LanternRiddleViewOptions,
): LanternRiddleView {
  const { container, revealDurationMs, onPick } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const cleanups: Array<() => void> = [];

  const root = doc.createElement("div");
  root.className = "h5g-lr-root";
  root.style.setProperty("--lr-duration", `${revealDurationMs}ms`);

  const lanternZone = doc.createElement("div");
  lanternZone.className = "h5g-lr-lantern-zone";

  const rope = doc.createElement("div");
  rope.className = "h5g-lr-rope";
  rope.setAttribute("aria-hidden", "true");

  const sway = doc.createElement("div");
  sway.className = "h5g-lr-sway";

  const halo = doc.createElement("div");
  halo.className = "h5g-lr-halo";
  halo.setAttribute("aria-hidden", "true");

  const lanternBtn = doc.createElement("button");
  lanternBtn.type = "button";
  lanternBtn.className = "h5g-lr-lantern-btn";
  lanternBtn.setAttribute("aria-label", "点击宫灯猜灯谜揭晓好礼");

  const lanternImg = doc.createElement("img");
  lanternImg.className = "h5g-lr-lantern-img";
  lanternImg.alt = "元宵宫灯";
  lanternImg.draggable = false;
  const onImgErr = (): void => {
    lanternBtn.classList.add("h5g-lr-fallback");
  };
  lanternImg.addEventListener("error", onImgErr);
  cleanups.push(() => lanternImg.removeEventListener("error", onImgErr));

  const fallback = doc.createElement("div");
  fallback.className = "h5g-lr-lantern-fallback";
  fallback.setAttribute("aria-hidden", "true");
  const capTop = doc.createElement("div");
  capTop.className = "h5g-lr-cap";
  const body = doc.createElement("div");
  body.className = "h5g-lr-body";
  body.textContent = "福";
  const capBot = doc.createElement("div");
  capBot.className = "h5g-lr-cap";
  const tassel = doc.createElement("div");
  tassel.className = "h5g-lr-tassel";
  fallback.appendChild(capTop);
  fallback.appendChild(body);
  fallback.appendChild(capBot);
  fallback.appendChild(tassel);

  lanternBtn.appendChild(lanternImg);
  lanternBtn.appendChild(fallback);
  const handleLanternClick = (): void => onPick();
  lanternBtn.addEventListener("click", handleLanternClick);
  cleanups.push(() => lanternBtn.removeEventListener("click", handleLanternClick));

  sway.appendChild(halo);
  sway.appendChild(lanternBtn);
  lanternZone.appendChild(rope);
  lanternZone.appendChild(sway);

  const card = doc.createElement("div");
  card.className = "h5g-lr-riddle-card";
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "今日灯谜");

  const head = doc.createElement("div");
  head.className = "h5g-lr-card-head";
  const badge = doc.createElement("span");
  badge.className = "h5g-lr-badge";
  const hint = doc.createElement("span");
  hint.className = "h5g-lr-hint";
  head.appendChild(badge);
  head.appendChild(hint);

  const promptEl = doc.createElement("p");
  promptEl.className = "h5g-lr-prompt";

  const optionsWrap = doc.createElement("div");
  optionsWrap.className = "h5g-lr-options";
  optionsWrap.setAttribute("role", "group");
  optionsWrap.setAttribute("aria-label", "谜底选项");

  const plaques: HTMLButtonElement[] = [];
  for (let i = 0; i < 3; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-lr-plaque";
    const optIdx = i;
    const handleOpt = (): void => onPick(optIdx);
    btn.addEventListener("click", handleOpt);
    cleanups.push(() => btn.removeEventListener("click", handleOpt));
    plaques.push(btn);
    optionsWrap.appendChild(btn);
  }

  const feedback = doc.createElement("div");
  feedback.className = "h5g-lr-feedback";

  card.appendChild(head);
  card.appendChild(promptEl);
  card.appendChild(optionsWrap);
  card.appendChild(feedback);

  root.appendChild(lanternZone);
  root.appendChild(card);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: LanternRiddleSkinConfig): void => {
    bindSkinCssVars(root, { ...skin });
    root.style.setProperty("--lr-primary", skin.themePrimary);
    root.style.setProperty("--lr-accent", skin.accentColor);
    root.style.setProperty("--lr-bg-top", skin.themeBgTop);
    root.style.setProperty("--lr-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--lr-glow", skin.glowColor);
    root.classList.toggle("h5g-lr-transparent", skin.bgImage.trim().length > 0);

    if (skin.lanternImage.trim().length > 0) {
      lanternBtn.classList.remove("h5g-lr-fallback");
      lanternImg.src = skin.lanternImage;
    } else {
      lanternBtn.classList.add("h5g-lr-fallback");
      lanternImg.removeAttribute("src");
    }
  };

  const renderState = (state: LanternRiddleState): void => {
    const riddle = FESTIVE_RIDDLES[state.riddleIndex % FESTIVE_RIDDLES.length]!;
    badge.textContent = `灯谜 #${(state.riddleIndex % FESTIVE_RIDDLES.length) + 1}`;
    hint.textContent = `提示：${riddle.hint}`;
    promptEl.textContent = riddle.prompt;

    for (let i = 0; i < plaques.length; i += 1) {
      const btn = plaques[i]!;
      btn.textContent = riddle.options[i] ?? "";
      btn.setAttribute("aria-label", `选择谜底 ${riddle.options[i] ?? ""}`);
      btn.classList.remove("h5g-lr-selected");
    }

    sway.classList.remove("h5g-lr-lit", "h5g-lr-revealed");

    if (state.kind === "idle") {
      feedback.textContent = "轻点任意谜底签牌，点亮宫灯揭晓好礼";
      return;
    }

    const picked = plaques[state.selectedIndex];
    if (picked) picked.classList.add("h5g-lr-selected");

    if (state.kind === "requesting") {
      feedback.textContent = "宫灯蓄光中，即将揭晓...";
      return;
    }

    if (state.kind === "animating") {
      void sway.offsetWidth;
      sway.classList.add("h5g-lr-lit");
      feedback.textContent = "金光渐盛 · 好运正在汇聚！";
      return;
    }

    sway.classList.add("h5g-lr-revealed");
    feedback.textContent = state.feedbackText || LANTERN_FEEDBACK_TEXT;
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
