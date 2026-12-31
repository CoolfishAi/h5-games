import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { MoneyCountState } from "./controller.js";
import type { MoneyCountSkinConfig } from "./manifest.js";

const MONEY_COUNT_CSS = `
.mc-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 20px;
  box-sizing: border-box;
  user-select: none;
  touch-action: none;
  overflow: hidden;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.mc-cash-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 22px;
  border-radius: 20px;
  background: linear-gradient(180deg, rgba(127, 29, 29, 0.92) 0%, rgba(69, 10, 10, 0.92) 100%);
  border: 2px solid #fde047;
  box-shadow: 0 10px 24px rgba(69, 10, 10, 0.36);
}
.mc-cash-label {
  font-size: 11px;
  font-weight: 800;
  color: #fef3c7;
  letter-spacing: 0.08em;
}
.mc-cash-value {
  font-size: 32px;
  font-weight: 900;
  color: #fde047;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}
.mc-cash-notes {
  font-size: 11px;
  font-weight: 700;
  color: #fecaca;
}
.mc-deck-zone {
  position: relative;
  width: 240px;
  height: 310px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.mc-stack-shadow {
  position: absolute;
  width: 176px;
  height: 274px;
  border-radius: 16px;
  background: linear-gradient(180deg, #b91c1c 0%, #7f1d1d 100%);
  border: 2px solid #fbbf24;
  box-shadow:
    0 6px 0 #991b1b,
    0 12px 0 #7f1d1d,
    0 20px 30px rgba(69, 10, 10, 0.45);
  transform: translateY(8px);
}
.mc-top-bill {
  position: relative;
  z-index: 3;
  width: 184px;
  height: 282px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.08s ease;
}
.mc-top-bill.mc-pop {
  transform: translateY(-10px) scale(1.03);
}
.mc-bill-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 10px 18px rgba(69, 10, 10, 0.38));
  pointer-events: none;
}
.mc-bill-fallback {
  width: 174px;
  height: 272px;
  border-radius: 16px;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 18px 14px;
  box-sizing: border-box;
  background: linear-gradient(160deg, var(--mc-primary, #dc2626) 0%, #f43f5e 45%, #b91c1c 100%);
  border: 3px solid var(--mc-accent, #fde047);
  color: #fef08a;
  box-shadow: inset 0 0 0 4px rgba(254, 240, 138, 0.28);
  pointer-events: none;
}
.mc-bill-emblem {
  width: 78px;
  height: 78px;
  border-radius: 50%;
  border: 3px solid #fde047;
  background: radial-gradient(circle, #fef08a 0%, #f59e0b 100%);
  color: #7f1d1d;
  font-size: 32px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
}
.mc-bill-text {
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 0.14em;
}
.mc-fly-ghost {
  position: absolute;
  z-index: 6;
  width: 156px;
  height: 240px;
  border-radius: 14px;
  background: linear-gradient(160deg, #ef4444 0%, #f59e0b 100%);
  border: 2px solid #fef08a;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fffbeb;
  font-size: 26px;
  font-weight: 900;
  pointer-events: none;
  animation: mc-fly-up 0.36s ease-out forwards;
}
.mc-swipe-hint {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 999px;
  background: rgba(127, 29, 29, 0.88);
  border: 1px solid rgba(254, 240, 138, 0.6);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  animation: mc-hint-bob 1.2s ease-in-out infinite;
}
@keyframes mc-fly-up {
  0% { transform: translateY(0) scale(0.96) rotate(-2deg); opacity: 0.95; }
  100% { transform: translateY(-210px) scale(0.74) rotate(8deg); opacity: 0; }
}
@keyframes mc-hint-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}
`;

export interface MoneyCountView {
  applySkin(skin: MoneyCountSkinConfig): void;
  renderState(state: MoneyCountState): void;
  triggerFlyEffect(): void;
  destroy(): void;
}

function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  if ("isContentEditable" in target && target.isContentEditable === true) {
    return true;
  }
  const tag =
    "tagName" in target && typeof target.tagName === "string"
      ? target.tagName.toUpperCase()
      : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function createMoneyCountView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: MoneyCountSkinConfig;
  readonly initialState: MoneyCountState;
  readonly minSwipePx: number;
  readonly isActive?: () => boolean;
  readonly onCountNote: () => void;
}): MoneyCountView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView;
  let skin = options.initialSkin;
  let state = options.initialState;
  let dragStartY: number | null = null;
  let swipeTriggered = false;
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  const stage = doc.createElement("div");
  stage.className = "mc-stage";
  stage.dataset["role"] = "money-count-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = MONEY_COUNT_CSS;
  stage.appendChild(styleEl);

  const cashPanel = doc.createElement("div");
  cashPanel.className = "mc-cash-panel";
  const cashLabel = doc.createElement("span");
  cashLabel.className = "mc-cash-label";
  cashLabel.textContent = "已数金额";
  const cashValue = doc.createElement("strong");
  cashValue.className = "mc-cash-value";
  const cashNotes = doc.createElement("span");
  cashNotes.className = "mc-cash-notes";
  cashPanel.append(cashLabel, cashValue, cashNotes);

  const deckZone = doc.createElement("div");
  deckZone.className = "mc-deck-zone";
  deckZone.dataset["role"] = "money-count-deck";
  deckZone.setAttribute("role", "button");
  deckZone.setAttribute("aria-label", "向上滑动或轻点快速数钞");

  const stackShadow = doc.createElement("div");
  stackShadow.className = "mc-stack-shadow";

  const topBill = doc.createElement("div");
  topBill.className = "mc-top-bill";

  const billImg = doc.createElement("img");
  billImg.className = "mc-bill-img";
  billImg.alt = "幸运钞票";
  billImg.draggable = false;

  const billFallback = doc.createElement("div");
  billFallback.className = "mc-bill-fallback";
  const fbTop = doc.createElement("span");
  fbTop.className = "mc-bill-text";
  const fbEmblem = doc.createElement("div");
  fbEmblem.className = "mc-bill-emblem";
  fbEmblem.textContent = "¥";
  const fbBottom = doc.createElement("span");
  fbBottom.className = "mc-bill-text";
  billFallback.append(fbTop, fbEmblem, fbBottom);

  const onImgError = (): void => {
    billImg.style.display = "none";
    billFallback.style.display = "flex";
  };
  billImg.addEventListener("error", onImgError);

  topBill.append(billImg, billFallback);
  deckZone.append(stackShadow, topBill);

  const hint = doc.createElement("div");
  hint.className = "mc-swipe-hint";
  hint.textContent = "向上猛滑 或 连续点击快速数钱";

  const scheduleCleanup = (fn: () => void, ms: number): void => {
    const t = setTimeout(() => {
      pendingTimers.delete(t);
      fn();
    }, ms);
    pendingTimers.add(t);
  };

  const spawnFlyEffect = (): void => {
    topBill.className = "mc-top-bill mc-pop";
    scheduleCleanup(() => {
      topBill.className = "mc-top-bill";
    }, 90);

    const ghost = doc.createElement("div");
    ghost.className = "mc-fly-ghost";
    ghost.textContent = "+¥100";
    deckZone.appendChild(ghost);
    scheduleCleanup(() => {
      if (ghost.parentElement === deckZone) {
        deckZone.removeChild(ghost);
      }
    }, 380);
  };

  const onPointerDown = (event: PointerEvent): void => {
    dragStartY = event.clientY;
    swipeTriggered = false;
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (dragStartY === null || swipeTriggered) {
      return;
    }
    const deltaY = event.clientY - dragStartY;
    if (deltaY <= -options.minSwipePx) {
      swipeTriggered = true;
      options.onCountNote();
    }
  };

  const onPointerUp = (): void => {
    if (dragStartY !== null && !swipeTriggered) {
      options.onCountNote();
    }
    dragStartY = null;
    swipeTriggered = false;
  };

  const onPointerCancel = (): void => {
    dragStartY = null;
    swipeTriggered = false;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const active = options.isActive
      ? options.isActive()
      : state.kind === "running";
    if (!active || isEditableTarget(event.target)) {
      return;
    }
    if (event.code === "ArrowUp" || event.code === "Space") {
      event.preventDefault();
      options.onCountNote();
    }
  };

  deckZone.addEventListener("pointerdown", onPointerDown);
  deckZone.addEventListener("pointermove", onPointerMove);
  deckZone.addEventListener("pointerup", onPointerUp);
  deckZone.addEventListener("pointercancel", onPointerCancel);
  win?.addEventListener("pointerup", onPointerUp);
  win?.addEventListener("pointercancel", onPointerCancel);
  win?.addEventListener("keydown", onKeyDown);

  stage.append(cashPanel, deckZone, hint);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const paint = (): void => {
    bindSkinCssVars(stage, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--mc-primary", skin.themePrimary);
    stage.style.setProperty("--mc-accent", skin.accentColor);

    fbTop.textContent = skin.billLabel;
    fbBottom.textContent = "幸运礼钞";

    if (skin.banknoteImage) {
      if (billImg.getAttribute("src") !== skin.banknoteImage) {
        billImg.style.display = "block";
        billFallback.style.display = "none";
        billImg.src = skin.banknoteImage;
      }
    } else {
      billImg.style.display = "none";
      billFallback.style.display = "flex";
    }

    cashValue.textContent = `¥${state.cashAmount.toLocaleString("zh-CN")}`;
    cashNotes.textContent = `已数 ${state.notesCount} 张 · 当前得分 ${state.score}`;
  };

  paint();

  return {
    applySkin(nextSkin: MoneyCountSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: MoneyCountState): void {
      state = nextState;
      paint();
    },
    triggerFlyEffect(): void {
      spawnFlyEffect();
    },
    destroy(): void {
      for (const t of pendingTimers) {
        clearTimeout(t);
      }
      pendingTimers.clear();
      billImg.removeEventListener("error", onImgError);
      deckZone.removeEventListener("pointerdown", onPointerDown);
      deckZone.removeEventListener("pointermove", onPointerMove);
      deckZone.removeEventListener("pointerup", onPointerUp);
      deckZone.removeEventListener("pointercancel", onPointerCancel);
      win?.removeEventListener("pointerup", onPointerUp);
      win?.removeEventListener("pointercancel", onPointerCancel);
      win?.removeEventListener("keydown", onKeyDown);
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
