import {
  AudioController,
  FixedTimestepLoop,
  ParticleSystem,
  SkinSpriteBank,
  createCanvasStage,
} from "@h5-games/canvas-kit";
import type { PrizeConfig } from "@h5-games/contract";
import type { RingTossState } from "./controller.js";
import type { RingTossSkinConfig } from "./manifest.js";
import {
  RING_TOSS_LOGICAL_HEIGHT,
  RING_TOSS_LOGICAL_WIDTH,
  createRingTossPhysicsStage,
  hitTestRingTossPedestal,
  isInsideLaunchRing,
  renderRingTossCanvas,
  shortRingTossPrizeName,
} from "./physics-stage.js";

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
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--rt-bg-top), var(--rt-bg-bottom));
}
.h5g-rt-root.h5g-rt-transparent {
  background: transparent;
}
.h5g-rt-canvas-host {
  position: relative;
  width: 100%;
  height: 100%;
  flex: 1;
  min-height: 310px;
}
.h5g-rt-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 8px 6px 10px;
  box-sizing: border-box;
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
}
.h5g-rt-slot.h5g-rt-slot-hit {
  border-color: #fef08a;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.55), 0 0 18px rgba(250, 204, 21, 0.5);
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
.h5g-rt-pedestal {
  width: 82%;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, #b45309, var(--rt-accent), #b45309);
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
  height: 92px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.h5g-rt-ring-btn {
  position: relative;
  width: 112px;
  height: 68px;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.h5g-rt-ring-img {
  width: 104px;
  height: 66px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.h5g-rt-ring-css {
  width: 92px;
  height: 44px;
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
  if (typeof doc.getElementById === "function" && doc.getElementById(STYLE_ID)) {
    return;
  }
  if (!doc.head || typeof doc.head.appendChild !== "function") {
    return;
  }
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RING_TOSS_CSS;
  doc.head.appendChild(style);
}

function collectRingTossSprites(
  skin: RingTossSkinConfig,
  prizes: readonly PrizeConfig[],
): Record<string, string> {
  const manifest: Record<string, string> = {};
  if (skin.ringImage.trim().length > 0) {
    manifest.ringImage = skin.ringImage.trim();
  }
  for (let i = 0; i < prizes.length; i += 1) {
    const url = prizes[i]?.imageUrl?.trim() ?? "";
    if (url.length > 0) {
      manifest[`prize-${i}`] = url;
    }
  }
  return manifest;
}

export interface RingTossViewOptions {
  readonly container: HTMLElement;
  readonly prizes: readonly PrizeConfig[];
  readonly tossDurationMs: number;
  readonly initialSkin: RingTossSkinConfig;
  readonly initialState: RingTossState;
  readonly muted?: boolean;
  readonly onToss: (aimIndex?: number) => void;
}

export interface RingTossView {
  applySkin(skin: RingTossSkinConfig): void;
  renderState(state: RingTossState): void;
  setMuted(muted: boolean): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

export function createRingTossView(options: RingTossViewOptions): RingTossView {
  const { container, tossDurationMs, onToss } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const displayPrizes = [...options.prizes];
  const cleanups: Array<() => void> = [];
  let skin: RingTossSkinConfig = options.initialSkin;
  let currentState: RingTossState = options.initialState;
  let destroyed = false;
  let paused = false;
  let postSettleTailSec = 0;

  const audio = new AudioController({ muted: options.muted ?? false });
  const particles = new ParticleSystem({ maxParticles: 150 });
  const physicsStage = createRingTossPhysicsStage({
    prizes: displayPrizes,
    tossDurationMs,
    logicalWidth: RING_TOSS_LOGICAL_WIDTH,
    logicalHeight: RING_TOSS_LOGICAL_HEIGHT,
  });

  const root = doc.createElement("div");
  root.className = "h5g-rt-root";
  root.style.setProperty("--rt-duration", `${tossDurationMs}ms`);

  const canvasHost = doc.createElement("div");
  canvasHost.className = "h5g-rt-canvas-host";
  root.appendChild(canvasHost);

  container.textContent = "";
  container.appendChild(root);

  const renderCanvas = (): void => {
    if (destroyed || !stage.ctx) return;
    stage.applyTransform();
    renderRingTossCanvas({
      ctx: stage.ctx,
      snapshot: physicsStage.getSnapshot(),
      skin,
      images: spriteBank.getAll(),
      particles,
    });
  };

  const spriteBank = new SkinSpriteBank({
    timeoutMs: 4000,
    onUpdate: () => {
      if (!destroyed && stage.ctx) {
        renderCanvas();
      }
    },
  });

  const stage = createCanvasStage({
    container: canvasHost,
    logicalWidth: RING_TOSS_LOGICAL_WIDTH,
    logicalHeight: RING_TOSS_LOGICAL_HEIGHT,
    maxDpr: 2,
    fit: "contain",
    ariaLabel: "庙会套圈圈展台",
    onResize: () => {
      renderCanvas();
    },
    onPointerMove: (pt) => {
      if (destroyed || paused || currentState.kind !== "idle") return;
      const hitIdx = hitTestRingTossPedestal(physicsStage.getPedestals(), pt.x, pt.y);
      if (hitIdx !== null) {
        physicsStage.setAimIndex(hitIdx);
        renderCanvas();
      }
    },
    onPointerDown: (pt) => {
      if (destroyed || paused) return;
      void audio.unlock();
      const hitIdx = hitTestRingTossPedestal(physicsStage.getPedestals(), pt.x, pt.y);
      if (hitIdx !== null) {
        physicsStage.setAimIndex(hitIdx);
        onToss(hitIdx);
        return;
      }
      if (isInsideLaunchRing(pt.x, pt.y)) {
        onToss(physicsStage.getSnapshot().aimIndex);
        return;
      }
      onToss(physicsStage.getSnapshot().aimIndex);
    },
  });

  const hasCanvas2d = stage.ctx !== null;
  if (hasCanvas2d) {
    stage.canvas.style.cursor = "pointer";
  } else {
    // Graceful DOM fallback for jsdom / headless environments where 2D context is unavailable
    if (canvasHost.parentElement === root) {
      root.removeChild(canvasHost);
    }
  }

  // DOM fallback elements (only mounted when 2D canvas context is null)
  let fallbackSlotButtons: HTMLButtonElement[] = [];
  let fallbackRingBtn: HTMLButtonElement | null = null;
  let fallbackRingImg: HTMLImageElement | null = null;
  let fallbackTip: HTMLDivElement | null = null;

  if (!hasCanvas2d) {
    const cols = displayPrizes.length > 6 ? 4 : 3;
    const fallbackWrap = doc.createElement("div");
    fallbackWrap.className = "h5g-rt-fallback";

    const booth = doc.createElement("div");
    booth.className = "h5g-rt-booth";
    booth.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    booth.setAttribute("role", "group");
    booth.setAttribute("aria-label", "庙会奖品陈列台");

    fallbackSlotButtons = [];
    for (let i = 0; i < displayPrizes.length; i += 1) {
      const prize = displayPrizes[i]!;
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "h5g-rt-slot";
      btn.setAttribute("aria-label", `套向 ${prize.name}`);

      const thumbWrap = doc.createElement("div");
      thumbWrap.className = "h5g-rt-thumb-wrap";
      const img = doc.createElement("img");
      img.className = "h5g-rt-thumb";
      img.alt = prize.name;
      img.src = prize.imageUrl;
      thumbWrap.appendChild(img);

      const pedestal = doc.createElement("div");
      pedestal.className = "h5g-rt-pedestal";
      pedestal.setAttribute("aria-hidden", "true");

      const label = doc.createElement("span");
      label.className = "h5g-rt-name";
      label.textContent = shortRingTossPrizeName(prize.name);

      btn.appendChild(thumbWrap);
      btn.appendChild(pedestal);
      btn.appendChild(label);

      const slotIdx = i;
      const handleSlotClick = (): void => {
        void audio.unlock();
        onToss(slotIdx);
      };
      btn.addEventListener("click", handleSlotClick);
      cleanups.push(() => btn.removeEventListener("click", handleSlotClick));

      fallbackSlotButtons.push(btn);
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
    const ringCss = doc.createElement("span");
    ringCss.className = "h5g-rt-ring-css";
    ringCss.setAttribute("aria-hidden", "true");

    ringBtn.appendChild(ringImg);
    ringBtn.appendChild(ringCss);

    const handleRingClick = (): void => {
      void audio.unlock();
      onToss();
    };
    ringBtn.addEventListener("click", handleRingClick);
    cleanups.push(() => ringBtn.removeEventListener("click", handleRingClick));

    const tip = doc.createElement("div");
    tip.className = "h5g-rt-tip";
    tip.textContent = "点击任意奖品或彩环即可抛圈";

    launchZone.appendChild(ringBtn);
    launchZone.appendChild(tip);
    fallbackWrap.appendChild(booth);
    fallbackWrap.appendChild(launchZone);
    root.appendChild(fallbackWrap);

    fallbackRingBtn = ringBtn;
    fallbackRingImg = ringImg;
    fallbackTip = tip;
  }

  const loop = new FixedTimestepLoop({
    update: (dt) => {
      if (destroyed || paused) return;
      particles.update(dt);
      const events = physicsStage.step(dt);

      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "pegHit") {
          audio.play(ev.outcomeKind === "win" ? "catch" : "tick");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: ev.outcomeKind === "win" ? 12 : 10,
            colors:
              ev.outcomeKind === "win"
                ? [skin.accentColor, "#FEF08A", "#FFFFFF"]
                : ["#FCA5A5", skin.boothAccent, "#FFFFFF"],
            speedMin: 70,
            speedMax: 210,
            gravity: 360,
            drag: 0.94,
            shapes: ["circle", "star"],
          });
        } else if (ev.kind === "settledWin") {
          audio.play("win");
          postSettleTailSec = 0.9;
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 34,
            colors: [skin.accentColor, skin.themePrimary, "#FEF08A", "#FFFFFF"],
            speedMin: 100,
            speedMax: 340,
            gravity: 380,
            drag: 0.96,
            shapes: ["star", "rect", "circle"],
          });
        } else if (ev.kind === "settledMiss") {
          audio.play("lose");
          postSettleTailSec = 0.5;
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 8,
            colors: ["#CBD5E1", skin.boothAccent],
            speedMin: 40,
            speedMax: 130,
            gravity: 260,
            drag: 0.92,
            shapes: ["circle"],
          });
        }
      }

      if (!physicsStage.isAnimating()) {
        postSettleTailSec = Math.max(0, postSettleTailSec - dt);
      }
    },
    render: () => {
      renderCanvas();
      if (
        !physicsStage.isAnimating() &&
        postSettleTailSec <= 0 &&
        particles.getActiveCount() === 0
      ) {
        loop.pause();
      }
    },
  });

  const ensureLoopRunning = (): void => {
    if (destroyed || paused || !hasCanvas2d) return;
    if (loop.getState() === "idle") {
      loop.start();
    } else if (loop.getState() === "paused") {
      loop.resume();
    }
  };

  const applySkin = (nextSkin: RingTossSkinConfig): void => {
    if (destroyed) return;
    skin = nextSkin;
    root.style.setProperty("--rt-primary", skin.themePrimary);
    root.style.setProperty("--rt-accent", skin.accentColor);
    root.style.setProperty("--rt-bg-top", skin.themeBgTop);
    root.style.setProperty("--rt-bg-bottom", skin.themeBgBottom);
    root.style.setProperty("--rt-booth-accent", skin.boothAccent);
    root.classList.toggle("h5g-rt-transparent", skin.bgImage.trim().length > 0);

    if (fallbackRingBtn && fallbackRingImg) {
      if (skin.ringImage.trim().length > 0) {
        fallbackRingBtn.classList.remove("h5g-rt-ring-fallback");
        fallbackRingImg.src = skin.ringImage;
      } else {
        fallbackRingBtn.classList.add("h5g-rt-ring-fallback");
        fallbackRingImg.removeAttribute("src");
      }
    }

    if (hasCanvas2d) {
      void spriteBank.sync(collectRingTossSprites(skin, displayPrizes));
      renderCanvas();
    }
  };

  const renderState = (state: RingTossState): void => {
    if (destroyed) return;
    const prevKind = currentState.kind;
    currentState = state;
    physicsStage.syncControllerState(state);

    if (state.kind === "tossing") {
      audio.play("tick");
      postSettleTailSec = 0.6;
      ensureLoopRunning();
    } else if (state.kind === "revealed") {
      if (state.outcome.kind === "win" && prevKind !== "revealed" && hasCanvas2d) {
        const ped = physicsStage.getPedestals()[state.targetIndex];
        if (ped && particles.getActiveCount() === 0) {
          particles.burst({
            x: ped.pegX,
            y: ped.pegY,
            count: 24,
            colors: [skin.accentColor, skin.themePrimary, "#FEF08A", "#FFFFFF"],
            speedMin: 90,
            speedMax: 290,
            gravity: 340,
            drag: 0.95,
            shapes: ["star", "circle"],
          });
          postSettleTailSec = 0.8;
          ensureLoopRunning();
        }
      }
    } else if (state.kind === "idle") {
      particles.clear();
      postSettleTailSec = 0;
      loop.pause();
    }

    if (!hasCanvas2d) {
      for (const btn of fallbackSlotButtons) {
        btn.classList.remove("h5g-rt-slot-hit");
      }
      if (fallbackTip) {
        if (state.kind === "idle") {
          fallbackTip.textContent = "点击任意奖品或彩环即可抛圈";
        } else if (state.kind === "requesting") {
          fallbackTip.textContent = "蓄力瞄准中...";
        } else if (state.kind === "tossing") {
          fallbackTip.textContent = "彩环划弧飞出中...";
        } else if (state.outcome.kind === "win") {
          fallbackSlotButtons[state.targetIndex]?.classList.add("h5g-rt-slot-hit");
          fallbackTip.textContent = "精准套中好礼！再次点击可继续抛环";
        } else {
          fallbackTip.textContent = "差一点点，点击彩环再来一圈！";
        }
      }
      return;
    }

    renderCanvas();
  };

  applySkin(options.initialSkin);
  renderState(options.initialState);

  return {
    applySkin,
    renderState,
    setMuted(muted: boolean): void {
      audio.setMuted(muted);
    },
    setPaused(nextPaused: boolean): void {
      paused = nextPaused;
      if (paused) {
        loop.pause();
      } else if (physicsStage.isAnimating() || particles.getActiveCount() > 0) {
        ensureLoopRunning();
      }
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      loop.destroy();
      particles.clear();
      spriteBank.clear();
      spriteBank.dispose();
      physicsStage.destroy();
      stage.destroy();
      void audio.dispose();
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
