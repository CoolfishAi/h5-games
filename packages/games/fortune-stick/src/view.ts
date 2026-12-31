import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  resolveFortuneBlessing,
  type FortuneStickState,
} from "./controller.js";
import type { FortuneStickSkinConfig } from "./manifest.js";

const FORTUNE_CSS = `
.fs-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 6px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.fs-arena {
  position: relative;
  width: 240px;
  height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.fs-cylinder-btn {
  position: relative;
  width: 200px;
  height: 224px;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  cursor: pointer;
}
.fs-cylinder-btn:disabled {
  cursor: not-allowed;
}
.fs-cylinder-img {
  width: 186px;
  height: 214px;
  object-fit: contain;
  filter: drop-shadow(0 12px 22px rgba(69, 10, 10, 0.45));
  transform-origin: bottom center;
}
.fs-cylinder-fallback {
  width: 112px;
  height: 168px;
  border-radius: 18px 18px 28px 28px;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: linear-gradient(180deg, #b91c1c 0%, var(--fs-primary, #dc2626) 50%, #7f1d1d 100%);
  border: 3px solid var(--fs-accent, #fde047);
  box-shadow: 0 12px 24px rgba(69, 10, 10, 0.5);
  color: #fef08a;
  font-size: 36px;
  font-weight: 900;
}
.fs-shaking .fs-cylinder-img,
.fs-shaking .fs-cylinder-fallback {
  animation: fs-rattle 0.16s linear infinite;
}
.fs-stick-pop {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  border-radius: 16px;
  background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
  border: 2px solid #dc2626;
  box-shadow: 0 12px 28px rgba(127, 29, 29, 0.45);
  z-index: 4;
  min-width: 152px;
  animation: fs-pop-up 0.4s cubic-bezier(0.22, 1.4, 0.36, 1) forwards;
}
.fs-stick-img {
  width: 34px;
  height: 54px;
  object-fit: contain;
  display: none;
}
.fs-stick-tier {
  padding: 2px 12px;
  border-radius: 999px;
  background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%);
  color: #fef08a;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.12em;
}
.fs-stick-blessing {
  font-size: 11px;
  font-weight: 800;
  color: #991b1b;
}
.fs-prize-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fs-prize-thumb {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  object-fit: cover;
  border: 1.5px solid #f59e0b;
}
.fs-prize-name {
  font-size: 12px;
  font-weight: 800;
  color: #450a0a;
  max-width: 136px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fs-hint {
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(69, 10, 10, 0.74);
  border: 1px solid rgba(254, 240, 138, 0.45);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 700;
}
@keyframes fs-rattle {
  0% { transform: rotate(-10deg) translateY(0); }
  50% { transform: rotate(10deg) translateY(-6px); }
  100% { transform: rotate(-10deg) translateY(0); }
}
@keyframes fs-pop-up {
  0% { transform: translate(-50%, 36px) scale(0.76); opacity: 0; }
  100% { transform: translate(-50%, -4px) scale(1); opacity: 1; }
}
`;

export interface FortuneStickView {
  applySkin(skin: FortuneStickSkinConfig): void;
  renderState(state: FortuneStickState): void;
  destroy(): void;
}

export function createFortuneStickView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: FortuneStickSkinConfig;
  readonly initialState: FortuneStickState;
  readonly onDrawStick: () => void;
}): FortuneStickView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenPrizeUrls = new Set<string>();
  const brokenStickUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "fs-stage";
  stage.dataset["role"] = "fortune-stick-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = FORTUNE_CSS;
  stage.appendChild(styleEl);

  const arena = doc.createElement("div");
  arena.className = "fs-arena";

  const cylBtn = doc.createElement("button");
  cylBtn.type = "button";
  cylBtn.className = "fs-cylinder-btn";
  cylBtn.dataset["role"] = "fortune-stick-cylinder";
  cylBtn.setAttribute("aria-label", "点击摇签祈福");

  const cylImg = doc.createElement("img");
  cylImg.className = "fs-cylinder-img";
  cylImg.alt = "幸运签筒";
  cylImg.draggable = false;

  const cylFallback = doc.createElement("div");
  cylFallback.className = "fs-cylinder-fallback";
  cylFallback.textContent = "签";

  const onCylError = (): void => {
    cylImg.style.display = "none";
    cylFallback.style.display = "flex";
  };
  cylImg.addEventListener("error", onCylError);
  cylBtn.append(cylImg, cylFallback);

  const stickPop = doc.createElement("div");
  stickPop.className = "fs-stick-pop";
  const stickImg = doc.createElement("img");
  stickImg.className = "fs-stick-img";
  stickImg.alt = "";
  stickImg.draggable = false;
  const onStickImgError = (): void => {
    const failedUrl = stickImg.getAttribute("src") ?? stickImg.src;
    if (failedUrl) {
      brokenStickUrls.add(failedUrl);
    }
    stickImg.style.display = "none";
  };
  stickImg.addEventListener("error", onStickImgError);

  const stickTier = doc.createElement("span");
  stickTier.className = "fs-stick-tier";
  const stickBlessing = doc.createElement("span");
  stickBlessing.className = "fs-stick-blessing";
  const prizeRow = doc.createElement("div");
  prizeRow.className = "fs-prize-row";
  const prizeThumb = doc.createElement("img");
  prizeThumb.className = "fs-prize-thumb";
  prizeThumb.alt = "";
  const prizeName = doc.createElement("span");
  prizeName.className = "fs-prize-name";

  const onPrizeThumbError = (): void => {
    const failedUrl = prizeThumb.getAttribute("src") ?? prizeThumb.src;
    if (failedUrl) {
      brokenPrizeUrls.add(failedUrl);
    }
    prizeThumb.style.display = "none";
  };
  prizeThumb.addEventListener("error", onPrizeThumbError);

  prizeRow.append(prizeThumb, prizeName);
  stickPop.append(stickImg, stickTier, stickBlessing, prizeRow);

  const hint = doc.createElement("div");
  hint.className = "fs-hint";

  const onCylClick = (): void => {
    options.onDrawStick();
  };
  cylBtn.addEventListener("click", onCylClick);

  arena.append(cylBtn, stickPop);
  stage.append(arena, hint);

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
    stage.style.setProperty("--fs-primary", skin.themePrimary);
    stage.style.setProperty("--fs-accent", skin.accentColor);

    const busy = state.kind === "requesting" || state.kind === "shaking";
    cylBtn.disabled = busy;
    cylBtn.className = busy
      ? "fs-cylinder-btn fs-shaking"
      : "fs-cylinder-btn";

    if (skin.cylinderImage) {
      if (cylImg.getAttribute("src") !== skin.cylinderImage) {
        cylImg.style.display = "block";
        cylFallback.style.display = "none";
        cylImg.src = skin.cylinderImage;
      }
    } else {
      cylImg.style.display = "none";
      cylFallback.style.display = "flex";
    }

    if (skin.stickImage && !brokenStickUrls.has(skin.stickImage)) {
      if (stickImg.getAttribute("src") !== skin.stickImage) {
        stickImg.style.display = "block";
        stickImg.src = skin.stickImage;
      }
    } else {
      stickImg.style.display = "none";
    }

    if (state.kind === "revealed") {
      const blessing = resolveFortuneBlessing(state.outcome);
      stickTier.textContent = blessing.tier;
      stickBlessing.textContent = blessing.blessing;
      if (state.outcome.kind === "win") {
        prizeName.textContent = state.outcome.record.prizeName;
        const url = state.outcome.record.prizeImageUrl?.trim() ?? "";
        if (url && !brokenPrizeUrls.has(url)) {
          if (prizeThumb.getAttribute("src") !== url) {
            prizeThumb.style.display = "block";
            prizeThumb.src = url;
          }
        } else {
          prizeThumb.style.display = "none";
        }
      } else {
        prizeName.textContent = state.outcome.prizeName;
        prizeThumb.style.display = "none";
      }
      stickPop.style.display = "flex";
      hint.textContent = "签文已落，可再次摇签祈福";
    } else if (busy) {
      stickPop.style.display = "none";
      hint.textContent = "诚心摇签中，吉签即将跃出...";
    } else {
      stickPop.style.display = "none";
      hint.textContent = "轻点签筒，求取今日上上签";
    }
  };

  paint();

  return {
    applySkin(nextSkin: FortuneStickSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: FortuneStickState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      cylBtn.removeEventListener("click", onCylClick);
      cylImg.removeEventListener("error", onCylError);
      stickImg.removeEventListener("error", onStickImgError);
      prizeThumb.removeEventListener("error", onPrizeThumbError);
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
