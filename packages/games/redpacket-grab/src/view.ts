import type { DrawOutcome, PrizeConfig } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import { ENVELOPE_COUNT, type RedpacketGrabState } from "./controller.js";
import type { RedpacketGrabSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-redpacket-grab-style";

const REDPACKET_GRAB_CSS = `
.h5g-rg-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 312px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 10px;
  padding: 10px 8px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--rg-bg-top), var(--rg-bg-bottom));
}
.h5g-rg-root.h5g-rg-transparent {
  background: transparent;
}
.h5g-rg-grid {
  width: 100%;
  max-width: 344px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px 10px;
  align-items: center;
  justify-items: center;
}
.h5g-rg-env {
  position: relative;
  width: 98px;
  height: 128px;
  border: none;
  padding: 0;
  border-radius: 16px;
  background: linear-gradient(165deg, #ef4444 0%, var(--rg-primary) 52%, #7f1d1d 100%);
  box-shadow: 0 10px 20px rgba(42, 6, 6, 0.48), inset 0 1px 0 rgba(254, 240, 138, 0.55);
  cursor: pointer;
  overflow: visible;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  animation: h5g-rg-float 3.2s ease-in-out infinite;
  transition: transform 0.16s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}
.h5g-rg-env:nth-child(2) { animation-delay: 0.35s; }
.h5g-rg-env:nth-child(3) { animation-delay: 0.7s; }
.h5g-rg-env:nth-child(4) { animation-delay: 1.05s; }
.h5g-rg-env:nth-child(5) { animation-delay: 1.4s; }
.h5g-rg-env:nth-child(6) { animation-delay: 1.75s; }
@keyframes h5g-rg-float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-5px); }
}
.h5g-rg-env:hover {
  transform: translateY(-6px) scale(1.04);
  box-shadow: 0 14px 26px rgba(42, 6, 6, 0.58), 0 0 0 2px var(--rg-accent);
}
.h5g-rg-env:not(.h5g-rg-img-fallback) {
  background: transparent;
  box-shadow: none;
}
.h5g-rg-env:not(.h5g-rg-img-fallback):hover {
  transform: translateY(-6px) scale(1.05);
  box-shadow: none;
}
.h5g-rg-env:not(.h5g-rg-img-fallback):hover .h5g-rg-env-img {
  filter: drop-shadow(0 12px 20px rgba(250, 204, 21, 0.45));
}
.h5g-rg-env.h5g-rg-dim {
  opacity: 0.58;
}
.h5g-rg-env-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 16px;
  filter: drop-shadow(0 10px 16px rgba(42, 6, 6, 0.52));
  transition: opacity 0.25s ease, transform 0.25s ease, filter 0.2s ease;
  pointer-events: none;
}
.h5g-rg-env-fallback {
  position: absolute;
  inset: 0;
  border-radius: 16px;
  border: 2px solid rgba(254, 240, 138, 0.45);
  overflow: hidden;
  display: none;
}
.h5g-rg-env.h5g-rg-img-fallback .h5g-rg-env-img {
  display: none;
}
.h5g-rg-env.h5g-rg-img-fallback .h5g-rg-env-fallback {
  display: block;
}
.h5g-rg-flap {
  display: none;
  position: absolute;
  top: 0;
  left: -8%;
  width: 116%;
  height: 46%;
  border-radius: 0 0 50% 50%;
  background: linear-gradient(180deg, #b91c1c 0%, var(--rg-primary) 100%);
  border-bottom: 2px solid rgba(254, 240, 138, 0.72);
  transform-origin: top center;
  transition: transform 0.36s cubic-bezier(0.22, 0.85, 0.32, 1), opacity 0.25s ease;
  z-index: 2;
  pointer-events: none;
}
.h5g-rg-env.h5g-rg-img-fallback .h5g-rg-flap {
  display: block;
}
.h5g-rg-seal {
  position: relative;
  z-index: 3;
  width: 32px;
  height: 32px;
  margin-top: -12px;
  border-radius: 999px;
  background: radial-gradient(circle at 34% 30%, #fef9c3 0%, var(--rg-seal) 52%, #b45309 100%);
  color: #7f1d1d;
  font-size: 14px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(69, 10, 10, 0.55), inset 0 1px 0 #fef9c3;
  border: 2px solid #fef08a;
  transition: transform 0.3s ease, opacity 0.25s ease;
  pointer-events: none;
}
.h5g-rg-num {
  position: absolute;
  bottom: 4px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(69, 10, 10, 0.72);
  color: #fef3c7;
  font-size: 10px;
  font-weight: 800;
  white-space: nowrap;
  pointer-events: none;
}
.h5g-rg-card {
  position: absolute;
  left: 6px;
  right: 6px;
  top: 18px;
  bottom: 18px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
  border: 2px solid var(--rg-accent);
  color: #7f1d1d;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 6px 4px;
  text-align: center;
  gap: 2px;
  opacity: 0;
  transform: translateY(18px) scale(0.84);
  transition: transform 0.36s cubic-bezier(0.22, 0.9, 0.32, 1.15), opacity 0.28s ease;
  z-index: 4;
  box-shadow: 0 6px 18px rgba(69, 10, 10, 0.4);
  pointer-events: none;
}
.h5g-rg-card-tag {
  font-size: 10px;
  font-weight: 800;
  color: #b45309;
}
.h5g-rg-card-name {
  font-size: 11px;
  font-weight: 900;
  line-height: 1.25;
  color: #7f1d1d;
  word-break: break-word;
}
.h5g-rg-sparks {
  position: absolute;
  inset: -14px;
  pointer-events: none;
  z-index: 5;
  opacity: 0;
}
.h5g-rg-spark {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #fef08a;
  box-shadow: 0 0 8px #facc15;
}
.h5g-rg-env.h5g-rg-tearing {
  animation: h5g-rg-shake var(--rg-duration, 1100ms) ease-in-out both;
  z-index: 6;
}
.h5g-rg-env.h5g-rg-tearing .h5g-rg-flap {
  transform: perspective(220px) rotateX(142deg);
  opacity: 0.72;
}
.h5g-rg-env.h5g-rg-tearing .h5g-rg-seal {
  transform: scale(1.45) rotate(22deg);
  opacity: 0;
}
.h5g-rg-env.h5g-rg-tearing .h5g-rg-sparks {
  opacity: 1;
}
.h5g-rg-env.h5g-rg-tearing .h5g-rg-spark {
  animation: h5g-rg-burst 0.75s ease-out forwards;
}
.h5g-rg-env.h5g-rg-revealed {
  animation: none;
  transform: scale(1.06);
  box-shadow: 0 0 0 2.5px #fef08a, 0 12px 26px rgba(250, 204, 21, 0.42);
  z-index: 6;
}
.h5g-rg-env:not(.h5g-rg-img-fallback).h5g-rg-revealed {
  box-shadow: none;
  filter: drop-shadow(0 0 14px rgba(250, 204, 21, 0.65));
}
.h5g-rg-env:not(.h5g-rg-img-fallback).h5g-rg-revealed .h5g-rg-env-img {
  opacity: 0.32;
  transform: scale(0.95);
}
.h5g-rg-env.h5g-rg-revealed .h5g-rg-seal,
.h5g-rg-env.h5g-rg-revealed .h5g-rg-num {
  opacity: 0;
}
.h5g-rg-env.h5g-rg-revealed .h5g-rg-flap {
  transform: perspective(220px) rotateX(155deg);
  opacity: 0.45;
}
.h5g-rg-env.h5g-rg-revealed .h5g-rg-card {
  opacity: 1;
  transform: translateY(-10px) scale(1);
}
@keyframes h5g-rg-shake {
  0% { transform: scale(1) rotate(0deg); }
  12% { transform: scale(1.05) rotate(-5deg); }
  24% { transform: scale(1.07) rotate(5deg); }
  36% { transform: scale(1.08) rotate(-4deg); }
  48% { transform: scale(1.08) rotate(4deg); }
  72% { transform: scale(1.1) rotate(0deg); }
  100% { transform: scale(1.06) rotate(0deg); }
}
@keyframes h5g-rg-burst {
  0% { transform: translate(-50%, -50%) scale(0.4); opacity: 1; }
  100% { transform: translate(calc(-50% + var(--sx, 0px)), calc(-50% + var(--sy, -40px))) scale(1.1); opacity: 0; }
}
.h5g-rg-tip {
  font-size: 11px;
  font-weight: 700;
  color: #fef08a;
  background: rgba(69, 10, 10, 0.78);
  border: 1px solid rgba(250, 204, 21, 0.4);
  padding: 3px 12px;
  border-radius: 999px;
}
`;

const ENVELOPE_LABELS = ["福", "禄", "寿", "喜", "财", "吉"] as const;
const SPARK_VECTORS: readonly [number, number][] = [
  [-46, -42],
  [0, -58],
  [48, -40],
  [58, 6],
  [38, 46],
  [-38, 48],
  [-58, 8],
  [-22, -52],
];

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = REDPACKET_GRAB_CSS;
  doc.head.appendChild(style);
}

function formatOutcomeText(outcome: DrawOutcome): {
  readonly tag: string;
  readonly name: string;
} {
  if (outcome.kind === "win") {
    const clean = outcome.record.prizeName
      .replace(/^[一二三四五六七八九十]+等奖\s*/, "")
      .trim();
    return {
      tag: "恭喜拆出",
      name: clean.length > 8 ? `${clean.slice(0, 8)}…` : clean,
    };
  }
  return {
    tag: "福气满满",
    name: outcome.message.length > 10 ? "再接再厉" : outcome.message,
  };
}

export interface RedpacketGrabViewOptions {
  readonly container: HTMLElement;
  readonly prizes: readonly PrizeConfig[];
  readonly tearDurationMs: number;
  readonly initialSkin: RedpacketGrabSkinConfig;
  readonly initialState: RedpacketGrabState;
  readonly onGrab: (envelopeIndex: number) => void;
}

export interface RedpacketGrabView {
  applySkin(skin: RedpacketGrabSkinConfig): void;
  renderState(state: RedpacketGrabState): void;
  destroy(): void;
}

export function createRedpacketGrabView(
  options: RedpacketGrabViewOptions,
): RedpacketGrabView {
  const { container, tearDurationMs, onGrab } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const cleanups: Array<() => void> = [];
  const root = doc.createElement("div");
  root.className = "h5g-rg-root";
  root.style.setProperty("--rg-duration", `${tearDurationMs}ms`);

  const grid = doc.createElement("div");
  grid.className = "h5g-rg-grid";
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "开年幸运红包墙");

  interface EnvelopeRefs {
    readonly button: HTMLButtonElement;
    readonly img: HTMLImageElement;
    readonly cardTag: HTMLSpanElement;
    readonly cardName: HTMLSpanElement;
  }

  const envelopes: EnvelopeRefs[] = [];

  for (let i = 0; i < ENVELOPE_COUNT; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-rg-env";
    btn.setAttribute("aria-label", `拆开第 ${i + 1} 个红包`);

    const img = doc.createElement("img");
    img.className = "h5g-rg-env-img";
    img.alt = "";
    img.draggable = false;
    const onImgErr = (): void => {
      btn.classList.add("h5g-rg-img-fallback");
    };
    img.addEventListener("error", onImgErr);
    cleanups.push(() => img.removeEventListener("error", onImgErr));

    const fallback = doc.createElement("span");
    fallback.className = "h5g-rg-env-fallback";
    fallback.setAttribute("aria-hidden", "true");

    const flap = doc.createElement("span");
    flap.className = "h5g-rg-flap";
    flap.setAttribute("aria-hidden", "true");

    const seal = doc.createElement("span");
    seal.className = "h5g-rg-seal";
    seal.textContent = ENVELOPE_LABELS[i] ?? "福";
    seal.setAttribute("aria-hidden", "true");

    const num = doc.createElement("span");
    num.className = "h5g-rg-num";
    num.textContent = `红包 ${i + 1}`;

    const card = doc.createElement("span");
    card.className = "h5g-rg-card";
    const cardTag = doc.createElement("span");
    cardTag.className = "h5g-rg-card-tag";
    const cardName = doc.createElement("span");
    cardName.className = "h5g-rg-card-name";
    card.appendChild(cardTag);
    card.appendChild(cardName);

    const sparks = doc.createElement("span");
    sparks.className = "h5g-rg-sparks";
    sparks.setAttribute("aria-hidden", "true");
    for (const [sx, sy] of SPARK_VECTORS) {
      const dot = doc.createElement("span");
      dot.className = "h5g-rg-spark";
      dot.style.setProperty("--sx", `${sx}px`);
      dot.style.setProperty("--sy", `${sy}px`);
      sparks.appendChild(dot);
    }

    btn.appendChild(img);
    btn.appendChild(fallback);
    btn.appendChild(flap);
    btn.appendChild(seal);
    btn.appendChild(num);
    btn.appendChild(card);
    btn.appendChild(sparks);

    const envIdx = i;
    const handleClick = (): void => onGrab(envIdx);
    btn.addEventListener("click", handleClick);
    cleanups.push(() => btn.removeEventListener("click", handleClick));

    envelopes.push({ button: btn, img, cardTag, cardName });
    grid.appendChild(btn);
  }

  const tip = doc.createElement("div");
  tip.className = "h5g-rg-tip";
  tip.textContent = "任选一枚金封红包，轻点拆出开年好礼";

  root.appendChild(grid);
  root.appendChild(tip);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: RedpacketGrabSkinConfig): void => {
    bindSkinCssVars(root, { ...skin });
    root.style.setProperty("--rg-primary", skin.themePrimary);
    root.style.setProperty("--rg-accent", skin.accentColor);
    root.style.setProperty("--rg-bg-top", skin.themeBgTop);
    root.style.setProperty("--rg-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--rg-seal", skin.sealColor);
    root.classList.toggle("h5g-rg-transparent", skin.bgImage.trim().length > 0);

    for (const ref of envelopes) {
      if (skin.envelopeImage.trim().length > 0) {
        ref.button.classList.remove("h5g-rg-img-fallback");
        ref.img.src = skin.envelopeImage;
      } else {
        ref.button.classList.add("h5g-rg-img-fallback");
        ref.img.removeAttribute("src");
      }
    }
  };

  const renderState = (state: RedpacketGrabState): void => {
    for (const ref of envelopes) {
      ref.button.classList.remove("h5g-rg-tearing", "h5g-rg-revealed", "h5g-rg-dim");
    }

    if (state.kind === "idle") {
      tip.textContent = "任选一枚金封红包，轻点拆出开年好礼";
      return;
    }
    if (state.kind === "requesting") {
      for (let i = 0; i < envelopes.length; i += 1) {
        if (i !== state.selectedIndex) {
          envelopes[i]!.button.classList.add("h5g-rg-dim");
        }
      }
      tip.textContent = "正在揭开火漆印...";
      return;
    }

    const target = envelopes[state.targetIndex];
    const outcomeText = formatOutcomeText(state.outcome);
    if (target) {
      target.cardTag.textContent = outcomeText.tag;
      target.cardName.textContent = outcomeText.name;
    }
    for (let i = 0; i < envelopes.length; i += 1) {
      if (i !== state.targetIndex) {
        envelopes[i]!.button.classList.add("h5g-rg-dim");
      }
    }

    if (state.kind === "animating" && target) {
      void target.button.offsetWidth;
      target.button.classList.add("h5g-rg-tearing");
      tip.textContent = "金光四溅，红包撕开中...";
      return;
    }

    if (target) {
      target.button.classList.add("h5g-rg-revealed");
    }
    tip.textContent =
      state.outcome.kind === "win"
        ? `拆中【${outcomeText.name}】！点击任意红包继续拆`
        : "收获满满福气！点击任意红包再拆一次";
  };

  applySkin(options.initialSkin);
  renderState(options.initialState);

  return {
    applySkin,
    renderState,
    destroy(): void {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
