import type { PrizeConfig } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { SlotMachineState } from "./controller.js";
import type { SlotMachineSkinConfig } from "./manifest.js";

const SLOT_CSS = `
.sm-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 6px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.sm-machine-wrap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  max-width: 344px;
}
.sm-cabinet {
  flex: 1;
  border-radius: 24px;
  padding: 12px 12px 14px;
  background: linear-gradient(180deg, #4c1d95 0%, var(--sm-primary, #7c3aed) 45%, #1e1b4b 100%);
  border: 3px solid var(--sm-accent, #facc15);
  box-shadow:
    inset 0 2px 8px rgba(255, 255, 255, 0.35),
    0 14px 32px rgba(0, 0, 0, 0.52),
    0 0 26px rgba(250, 204, 21, 0.25);
}
.sm-bulbs {
  display: flex;
  justify-content: space-between;
  padding: 0 6px 8px;
}
.sm-bulb {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fef08a;
  box-shadow: 0 0 8px #facc15;
  animation: sm-blink 1.2s ease-in-out infinite;
}
.sm-bulb:nth-child(2n) {
  background: #f472b6;
  box-shadow: 0 0 8px #f472b6;
  animation-delay: 0.6s;
}
.sm-window {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  padding: 10px 8px;
  border-radius: 16px;
  background: linear-gradient(180deg, #09051a 0%, #1c103b 50%, #09051a 100%);
  border: 2px solid rgba(250, 204, 21, 0.72);
  box-shadow: inset 0 6px 14px rgba(0, 0, 0, 0.75);
}
.sm-payline {
  position: absolute;
  left: 4px;
  right: 4px;
  top: 50%;
  height: 2px;
  transform: translateY(-50%);
  background: linear-gradient(90deg, transparent, rgba(250, 204, 21, 0.75), transparent);
  pointer-events: none;
  z-index: 3;
}
.sm-reel {
  position: relative;
  height: 112px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fffbeb 0%, #ffffff 50%, #fef3c7 100%);
  border: 1.5px solid rgba(250, 204, 21, 0.6);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  overflow: hidden;
  padding: 6px 4px;
  box-sizing: border-box;
  box-shadow: inset 0 8px 12px rgba(15, 23, 42, 0.14), inset 0 -8px 12px rgba(15, 23, 42, 0.14);
}
.sm-spinning .sm-reel-body {
  animation: sm-reel-spin 0.18s linear infinite;
}
.sm-spinning .sm-reel:nth-child(2) .sm-reel-body {
  animation-duration: 0.15s;
}
.sm-spinning .sm-reel:nth-child(3) .sm-reel-body {
  animation-duration: 0.21s;
}
.sm-reel-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
}
.sm-reel-img {
  width: 58px;
  height: 58px;
  border-radius: 12px;
  object-fit: cover;
  border: 1.5px solid rgba(245, 158, 11, 0.45);
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.18);
}
.sm-reel-fallback {
  width: 58px;
  height: 58px;
  border-radius: 12px;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  background: linear-gradient(135deg, #fde68a, #f59e0b);
  color: #7c2d12;
  font-weight: 900;
}
.sm-reel-label {
  font-size: 10px;
  font-weight: 800;
  color: #4c1d95;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}
.sm-status-bar {
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(15, 7, 40, 0.72);
  border: 1px solid rgba(250, 204, 21, 0.48);
  text-align: center;
  font-size: 12px;
  font-weight: 800;
  color: #fef08a;
}
.sm-win .sm-window {
  box-shadow: 0 0 24px rgba(250, 204, 21, 0.65), inset 0 6px 14px rgba(0, 0, 0, 0.75);
}
.sm-lever-btn {
  width: 34px;
  height: 112px;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  cursor: pointer;
  flex-shrink: 0;
}
.sm-lever-btn:disabled {
  cursor: not-allowed;
  opacity: 0.72;
}
.sm-lever-knob {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 30%, #fda4af 0%, var(--sm-lever, #e11d48) 55%, #881337 100%);
  border: 2px solid #fef08a;
  box-shadow: 0 4px 10px rgba(225, 29, 72, 0.55);
  transition: transform 0.2s ease;
}
.sm-lever-stem {
  width: 8px;
  height: 56px;
  margin-top: -3px;
  border-radius: 4px;
  background: linear-gradient(90deg, #e2e8f0, #94a3b8, #cbd5e1);
  border: 1px solid #475569;
  transition: transform 0.2s ease;
  transform-origin: bottom center;
}
.sm-lever-base {
  width: 20px;
  height: 22px;
  margin-top: -2px;
  border-radius: 6px;
  background: linear-gradient(180deg, #fde047, #b45309);
  border: 1.5px solid #fef9c3;
}
.sm-pulled .sm-lever-knob {
  transform: translateY(34px) scale(0.94);
}
.sm-pulled .sm-lever-stem {
  transform: scaleY(0.42);
}
.sm-paused .sm-reel-body,
.sm-paused .sm-bulb {
  animation-play-state: paused;
}
@keyframes sm-blink {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.85); }
}
@keyframes sm-reel-spin {
  0% { transform: translateY(-18px); opacity: 0.55; }
  50% { transform: translateY(18px); opacity: 1; }
  100% { transform: translateY(-18px); opacity: 0.55; }
}
`;

export interface SlotMachineView {
  applySkin(skin: SlotMachineSkinConfig): void;
  renderState(state: SlotMachineState): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

interface ReelRef {
  readonly img: HTMLImageElement;
  readonly fallback: HTMLSpanElement;
  readonly label: HTMLSpanElement;
  readonly onImgError: () => void;
}

export function createSlotMachineView(options: {
  readonly container: HTMLElement;
  readonly prizes: readonly PrizeConfig[];
  readonly spinDurationMs?: number;
  readonly initialSkin: SlotMachineSkinConfig;
  readonly initialState: SlotMachineState;
  readonly onPullLever: () => void;
}): SlotMachineView {
  const doc = options.container.ownerDocument;
  const spinDurationMs = options.spinDurationMs ?? 2200;
  const SPIN_STEP_MS = 80;
  let skin = options.initialSkin;
  let state = options.initialState;
  let rafId: number | null = null;
  let stepTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastFrameTs: number | null = null;
  let stepAccumulatorMs = 0;
  let paused = false;
  let destroyed = false;
  let spinTick = 0;
  let spinElapsedMs = 0;
  let displayedSpinReels: [number, number, number] = [0, 1, 2];

  const stopSpinCycle = (): void => {
    if (
      rafId !== null &&
      typeof globalThis.cancelAnimationFrame === "function"
    ) {
      globalThis.cancelAnimationFrame(rafId);
    }
    rafId = null;
    if (stepTimeoutId !== null) {
      clearTimeout(stepTimeoutId);
      stepTimeoutId = null;
    }
    lastFrameTs = null;
  };

  const stage = doc.createElement("div");
  stage.className = "sm-stage";
  stage.dataset["role"] = "slot-machine-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = SLOT_CSS;
  stage.appendChild(styleEl);

  const wrap = doc.createElement("div");
  wrap.className = "sm-machine-wrap";

  const cabinet = doc.createElement("div");
  cabinet.className = "sm-cabinet";

  const bulbs = doc.createElement("div");
  bulbs.className = "sm-bulbs";
  for (let i = 0; i < 9; i += 1) {
    const bulb = doc.createElement("span");
    bulb.className = "sm-bulb";
    bulbs.appendChild(bulb);
  }

  const winBox = doc.createElement("div");
  winBox.className = "sm-window";

  const payline = doc.createElement("div");
  payline.className = "sm-payline";
  winBox.appendChild(payline);

  const reels: ReelRef[] = [];
  for (let i = 0; i < 3; i += 1) {
    const reel = doc.createElement("div");
    reel.className = "sm-reel";
    reel.dataset["reelIndex"] = String(i);

    const body = doc.createElement("div");
    body.className = "sm-reel-body";

    const img = doc.createElement("img");
    img.className = "sm-reel-img";
    img.alt = "";
    img.draggable = false;

    const fallback = doc.createElement("span");
    fallback.className = "sm-reel-fallback";
    fallback.textContent = "7";

    const label = doc.createElement("span");
    label.className = "sm-reel-label";

    const onImgError = (): void => {
      img.style.display = "none";
      fallback.style.display = "inline-flex";
    };
    img.addEventListener("error", onImgError);

    body.append(img, fallback, label);
    reel.appendChild(body);
    winBox.appendChild(reel);
    reels.push({ img, fallback, label, onImgError });
  }

  const statusBar = doc.createElement("div");
  statusBar.className = "sm-status-bar";

  cabinet.append(bulbs, winBox, statusBar);

  const leverBtn = doc.createElement("button");
  leverBtn.type = "button";
  leverBtn.className = "sm-lever-btn";
  leverBtn.dataset["role"] = "slot-machine-lever";
  leverBtn.setAttribute("aria-label", "拉动老虎机拉杆抽奖");
  const leverKnob = doc.createElement("span");
  leverKnob.className = "sm-lever-knob";
  const leverStem = doc.createElement("span");
  leverStem.className = "sm-lever-stem";
  const leverBase = doc.createElement("span");
  leverBase.className = "sm-lever-base";
  leverBtn.append(leverKnob, leverStem, leverBase);

  const onLeverClick = (): void => {
    options.onPullLever();
  };
  leverBtn.addEventListener("click", onLeverClick);

  wrap.append(cabinet, leverBtn);
  stage.appendChild(wrap);

  options.container.textContent = "";
  options.container.appendChild(stage);

  const paint = (): void => {
    bindSkinCssVars(stage, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
      cabinetAccent: skin.cabinetAccent,
    });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--sm-primary", skin.themePrimary);
    stage.style.setProperty("--sm-accent", skin.accentColor);
    stage.style.setProperty("--sm-lever", skin.cabinetAccent);

    const busy = state.kind === "requesting" || state.kind === "spinning";
    leverBtn.disabled = busy;

    const wrapClasses = ["sm-machine-wrap"];
    if (state.kind === "requesting" || state.kind === "spinning") {
      wrapClasses.push("sm-pulled");
    }
    if (state.kind === "spinning") {
      wrapClasses.push("sm-spinning");
    }
    if (paused) {
      wrapClasses.push("sm-paused");
    }
    if (state.kind === "revealed" && state.outcome.kind === "win") {
      wrapClasses.push("sm-win");
    }
    wrap.className = wrapClasses.join(" ");

    const indices =
      state.kind === "spinning" ? displayedSpinReels : state.reels;
    for (let i = 0; i < reels.length; i += 1) {
      const reelRef = reels[i]!;
      const prizeIdx = indices[i] ?? 0;
      const prize = options.prizes[prizeIdx] ?? options.prizes[0];
      const name = prize?.name ?? "幸运好礼";
      const url = prize?.imageUrl?.trim() ?? "";

      reelRef.label.textContent = name;
      if (url.length > 0) {
        if (reelRef.img.getAttribute("src") !== url) {
          reelRef.img.style.display = "block";
          reelRef.fallback.style.display = "none";
          reelRef.img.src = url;
        }
      } else {
        reelRef.img.style.display = "none";
        reelRef.fallback.style.display = "inline-flex";
      }
    }

    if (state.kind === "requesting") {
      statusBar.textContent = "正在连接幸运奖池...";
    } else if (state.kind === "spinning") {
      statusBar.textContent = "三轮极速飞转中...";
    } else if (state.kind === "revealed") {
      statusBar.textContent =
        state.outcome.kind === "win"
          ? `三连命中 · ${state.outcome.record.prizeName}`
          : state.outcome.prizeName;
    } else {
      statusBar.textContent = "三连同图标立得对应豪礼";
    }
  };

  const computeSpinReels = (
    target: readonly [number, number, number],
    prizeCount: number,
  ): void => {
    const lock0 = Math.round(spinDurationMs * 0.55);
    const lock1 = Math.round(spinDurationMs * 0.78);
    const lock2 = Math.round(spinDurationMs * 0.96);
    displayedSpinReels = [
      spinElapsedMs >= lock0 ? target[0] : (spinTick + 1) % prizeCount,
      spinElapsedMs >= lock1 ? target[1] : (spinTick + 2) % prizeCount,
      spinElapsedMs >= lock2 ? target[2] : (spinTick + 3) % prizeCount,
    ];
    // Guarantee frame-0 diversity when 2+ prizes exist so target isn't spoiled upfront
    if (
      spinElapsedMs === 0 &&
      prizeCount >= 2 &&
      displayedSpinReels[0] === displayedSpinReels[1] &&
      displayedSpinReels[1] === displayedSpinReels[2]
    ) {
      displayedSpinReels[1] = (displayedSpinReels[0] + 1) % prizeCount;
    }
  };

  const scheduleNextSpinStep = (): void => {
    if (destroyed || paused || state.kind !== "spinning") {
      return;
    }
    const lock2 = Math.round(spinDurationMs * 0.96);
    if (spinElapsedMs >= lock2) {
      return;
    }
    const target = state.targetReels;
    const prizeCount = Math.max(1, options.prizes.length);
    const hasRaf =
      typeof globalThis.requestAnimationFrame === "function" &&
      typeof globalThis.cancelAnimationFrame === "function";

    if (hasRaf) {
      rafId = globalThis.requestAnimationFrame((timestamp) => {
        rafId = null;
        if (destroyed || paused || state.kind !== "spinning") {
          return;
        }
        const deltaMs =
          lastFrameTs === null
            ? 16
            : Math.max(0, Math.min(250, timestamp - lastFrameTs));
        lastFrameTs = timestamp;
        const prevElapsed = spinElapsedMs;
        spinElapsedMs += deltaMs;
        stepAccumulatorMs += deltaMs;

        const lock0 = Math.round(spinDurationMs * 0.55);
        const lock1 = Math.round(spinDurationMs * 0.78);
        const crossedLock =
          (prevElapsed < lock0 && spinElapsedMs >= lock0) ||
          (prevElapsed < lock1 && spinElapsedMs >= lock1) ||
          (prevElapsed < lock2 && spinElapsedMs >= lock2);

        if (stepAccumulatorMs >= SPIN_STEP_MS || crossedLock) {
          if (stepAccumulatorMs >= SPIN_STEP_MS) {
            const ticks = Math.floor(stepAccumulatorMs / SPIN_STEP_MS);
            spinTick += ticks;
            stepAccumulatorMs %= SPIN_STEP_MS;
          }
          computeSpinReels(target, prizeCount);
          paint();
        }
        scheduleNextSpinStep();
      });
      return;
    }

    stepTimeoutId = setTimeout(() => {
      stepTimeoutId = null;
      if (destroyed || paused || state.kind !== "spinning") {
        return;
      }
      spinTick += 1;
      spinElapsedMs += SPIN_STEP_MS;
      computeSpinReels(target, prizeCount);
      paint();
      scheduleNextSpinStep();
    }, SPIN_STEP_MS);
  };

  const syncSpinCycle = (): void => {
    if (state.kind !== "spinning") {
      stopSpinCycle();
      return;
    }
    const prizeCount = Math.max(1, options.prizes.length);
    stopSpinCycle();
    spinTick = 0;
    spinElapsedMs = 0;
    stepAccumulatorMs = 0;
    computeSpinReels(state.targetReels, prizeCount);
    scheduleNextSpinStep();
  };

  syncSpinCycle();
  paint();

  return {
    applySkin(nextSkin: SlotMachineSkinConfig): void {
      if (destroyed) {
        return;
      }
      skin = nextSkin;
      paint();
    },
    renderState(nextState: SlotMachineState): void {
      if (destroyed) {
        return;
      }
      const prevKind = state.kind;
      state = nextState;
      if (state.kind === "spinning" && prevKind !== "spinning") {
        syncSpinCycle();
      } else if (state.kind !== "spinning") {
        stopSpinCycle();
      }
      paint();
    },
    setPaused(nextPaused: boolean): void {
      if (destroyed || paused === nextPaused) {
        return;
      }
      paused = nextPaused;
      if (paused) {
        stopSpinCycle();
      } else if (state.kind === "spinning") {
        scheduleNextSpinStep();
      }
      paint();
    },
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      stopSpinCycle();
      leverBtn.removeEventListener("click", onLeverClick);
      for (const reel of reels) {
        reel.img.removeEventListener("error", reel.onImgError);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
