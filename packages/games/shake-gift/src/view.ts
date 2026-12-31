import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { ShakeGiftState } from "./controller.js";
import type { ShakeGiftSkinConfig } from "./manifest.js";

const SHAKE_CSS = `
.sg-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 8px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.sg-center-btn {
  position: relative;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  border: 3px solid rgba(254, 240, 138, 0.78);
  background: radial-gradient(circle at 50% 45%, rgba(254, 240, 138, 0.28) 0%, rgba(190, 18, 60, 0.44) 68%, rgba(88, 12, 42, 0.72) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.42), 0 0 36px rgba(250, 204, 21, 0.28);
  transition: transform 0.14s ease;
}
.sg-center-btn:active:not(:disabled) {
  transform: scale(0.95);
}
.sg-center-btn:disabled {
  cursor: not-allowed;
}
.sg-waves {
  position: absolute;
  inset: -14px;
  border-radius: 50%;
  border: 2px dashed rgba(254, 240, 138, 0.52);
  animation: sg-pulse-ring 2.2s ease-in-out infinite;
  pointer-events: none;
}
.sg-gift-img {
  width: 164px;
  height: 164px;
  object-fit: contain;
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.42));
  animation: sg-idle-wiggle 2.1s ease-in-out infinite;
}
.sg-gift-fallback {
  width: 136px;
  height: 136px;
  border-radius: 28px;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 64px;
  background: linear-gradient(135deg, var(--sg-primary, #e11d48) 0%, #fbbf24 100%);
  border: 3px solid #fef08a;
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.35);
}
.sg-shaking .sg-gift-img,
.sg-shaking .sg-gift-fallback {
  animation: sg-hard-shake 0.18s linear infinite;
}
.sg-revealed-card {
  display: none;
  align-items: center;
  gap: 8px;
  padding: 6px 14px 6px 8px;
  border-radius: 999px;
  background: rgba(45, 6, 28, 0.88);
  border: 1.5px solid #fde047;
  color: #fffbeb;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
}
.sg-prize-thumb {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  object-fit: cover;
  border: 1.5px solid #fde047;
}
.sg-prize-fallback {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  background: rgba(254, 240, 138, 0.2);
}
.sg-prize-name {
  font-size: 13px;
  font-weight: 800;
  color: #fef08a;
}
.sg-hint {
  font-size: 12px;
  font-weight: 800;
  color: #fef3c7;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(59, 7, 38, 0.72);
  border: 1px solid rgba(254, 240, 138, 0.38);
}
.sg-motion-btn {
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid rgba(254, 240, 138, 0.55);
  background: rgba(88, 12, 42, 0.82);
  color: #fef08a;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
@keyframes sg-pulse-ring {
  0%, 100% { transform: scale(0.98); opacity: 0.45; }
  50% { transform: scale(1.06); opacity: 0.9; }
}
@keyframes sg-idle-wiggle {
  0%, 100% { transform: rotate(-4deg) translateY(0); }
  25% { transform: rotate(5deg) translateY(-4px); }
  50% { transform: rotate(-3deg) translateY(0); }
  75% { transform: rotate(4deg) translateY(-3px); }
}
@keyframes sg-hard-shake {
  0% { transform: translate(-7px, -4px) rotate(-14deg) scale(1.06); }
  50% { transform: translate(7px, 4px) rotate(14deg) scale(1.08); }
  100% { transform: translate(-7px, -4px) rotate(-14deg) scale(1.06); }
}
`;

export interface ShakeGiftView {
  applySkin(skin: ShakeGiftSkinConfig): void;
  renderState(state: ShakeGiftState): void;
  destroy(): void;
}

export function createShakeGiftView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: ShakeGiftSkinConfig;
  readonly initialState: ShakeGiftState;
  readonly onShakeClick: () => void;
  readonly canRequestMotionPermission: boolean;
  readonly onRequestMotionPermission: () => Promise<void>;
}): ShakeGiftView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenPrizeUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "sg-stage";
  stage.dataset["role"] = "shake-gift-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = SHAKE_CSS;
  stage.appendChild(styleEl);

  const centerBtn = doc.createElement("button");
  centerBtn.type = "button";
  centerBtn.className = "sg-center-btn";
  centerBtn.dataset["role"] = "shake-gift-trigger";
  centerBtn.setAttribute("aria-label", "点击或摇动手机开礼盒");

  const waves = doc.createElement("span");
  waves.className = "sg-waves";

  const giftImg = doc.createElement("img");
  giftImg.className = "sg-gift-img";
  giftImg.alt = "摇一摇惊喜礼盒";
  giftImg.draggable = false;

  const giftFallback = doc.createElement("div");
  giftFallback.className = "sg-gift-fallback";
  giftFallback.textContent = "🎁";

  const onGiftImgError = (): void => {
    giftImg.style.display = "none";
    giftFallback.style.display = "flex";
  };
  giftImg.addEventListener("error", onGiftImgError);

  centerBtn.append(waves, giftImg, giftFallback);

  const revealedCard = doc.createElement("div");
  revealedCard.className = "sg-revealed-card";
  const prizeThumb = doc.createElement("img");
  prizeThumb.className = "sg-prize-thumb";
  prizeThumb.alt = "";
  const prizeFallback = doc.createElement("span");
  prizeFallback.className = "sg-prize-fallback";
  prizeFallback.textContent = "🎁";
  const prizeName = doc.createElement("span");
  prizeName.className = "sg-prize-name";

  const onPrizeThumbError = (): void => {
    const failedUrl = prizeThumb.getAttribute("src") ?? prizeThumb.src;
    if (failedUrl) {
      brokenPrizeUrls.add(failedUrl);
    }
    prizeThumb.style.display = "none";
    prizeFallback.style.display = "inline-flex";
  };
  prizeThumb.addEventListener("error", onPrizeThumbError);
  revealedCard.append(prizeThumb, prizeFallback, prizeName);

  const hint = doc.createElement("div");
  hint.className = "sg-hint";

  let motionBtn: HTMLButtonElement | null = null;
  const onMotionClick = (): void => {
    void options.onRequestMotionPermission().then(() => {
      if (motionBtn) {
        motionBtn.style.display = "none";
      }
    });
  };
  if (options.canRequestMotionPermission) {
    motionBtn = doc.createElement("button");
    motionBtn.type = "button";
    motionBtn.className = "sg-motion-btn";
    motionBtn.textContent = "开启摇一摇体感";
    motionBtn.addEventListener("click", onMotionClick);
  }

  const onCenterClick = (): void => {
    options.onShakeClick();
  };
  centerBtn.addEventListener("click", onCenterClick);

  stage.append(centerBtn, revealedCard, hint);
  if (motionBtn) {
    stage.appendChild(motionBtn);
  }

  options.container.textContent = "";
  options.container.appendChild(stage);

  const paint = (): void => {
    bindSkinCssVars(stage, { ...skin });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--sg-primary", skin.themePrimary);
    stage.style.setProperty("--sg-accent", skin.accentColor);

    const busy = state.kind === "requesting" || state.kind === "shaking";
    centerBtn.disabled = busy;
    centerBtn.className = busy ? "sg-center-btn sg-shaking" : "sg-center-btn";

    if (skin.giftBoxImage) {
      if (giftImg.getAttribute("src") !== skin.giftBoxImage) {
        giftImg.style.display = "block";
        giftFallback.style.display = "none";
        giftImg.src = skin.giftBoxImage;
      }
    } else {
      giftImg.style.display = "none";
      giftFallback.style.display = "flex";
    }

    if (state.kind === "revealed") {
      revealedCard.style.display = "flex";
      if (state.outcome.kind === "win") {
        prizeName.textContent = state.outcome.record.prizeName;
        const url = state.outcome.record.prizeImageUrl?.trim() ?? "";
        if (url && !brokenPrizeUrls.has(url)) {
          if (prizeThumb.getAttribute("src") !== url) {
            prizeThumb.style.display = "block";
            prizeFallback.style.display = "none";
            prizeThumb.src = url;
          }
        } else {
          prizeThumb.style.display = "none";
          prizeFallback.style.display = "inline-flex";
        }
      } else {
        prizeName.textContent = state.outcome.prizeName;
        prizeThumb.style.display = "none";
        prizeFallback.style.display = "inline-flex";
      }
      hint.textContent = "再摇一次继续赢好礼";
    } else if (busy) {
      revealedCard.style.display = "none";
      hint.textContent = "礼盒疯狂摇动中...";
    } else {
      revealedCard.style.display = "none";
      hint.textContent = "摇动手机或轻触礼盒开奖";
    }
  };

  paint();

  return {
    applySkin(nextSkin: ShakeGiftSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: ShakeGiftState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      centerBtn.removeEventListener("click", onCenterClick);
      giftImg.removeEventListener("error", onGiftImgError);
      prizeThumb.removeEventListener("error", onPrizeThumbError);
      if (motionBtn) {
        motionBtn.removeEventListener("click", onMotionClick);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
