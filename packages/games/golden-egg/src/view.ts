import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { GoldenEggState } from "./controller.js";
import type { GoldenEggSkinConfig } from "./manifest.js";

const EGG_STAGE_CSS = `
.ge-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding: 18px 8px 12px;
  box-sizing: border-box;
  border-radius: 20px;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
}
.ge-stage *, .ge-stage *::before, .ge-stage *::after { box-sizing: border-box; }
.ge-grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  align-items: end;
}
.ge-egg-btn {
  position: relative;
  border: none;
  background: transparent;
  padding: 24px 2px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.16s ease, opacity 0.18s ease;
}
.ge-egg-btn:hover:not(:disabled) { transform: translateY(-4px) scale(1.03); }
.ge-egg-btn:disabled { cursor: default; }
.ge-egg-visual {
  position: relative;
  width: 96px;
  height: 118px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ge-egg-img {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 10px 14px rgba(0, 0, 0, 0.45));
  animation: ge-float 2.8s ease-in-out infinite;
}
.ge-egg-btn:nth-child(2) .ge-egg-img { animation-delay: 0.45s; }
.ge-egg-btn:nth-child(3) .ge-egg-img { animation-delay: 0.9s; }
.ge-egg-fallback {
  width: 78px;
  height: 102px;
  border-radius: 50% 50% 45% 45% / 60% 60% 40% 40%;
  background: radial-gradient(circle at 32% 28%, #fffbeb 0%, #fde047 36%, #d97706 78%, #78350f 100%);
  border: 2px solid #fef08a;
  box-shadow: 0 10px 18px rgba(0, 0, 0, 0.45), inset 0 -6px 12px rgba(120, 53, 15, 0.45);
}
.ge-burst-rays {
  position: absolute;
  inset: -14px;
  z-index: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(254, 240, 138, 0.85) 0%, rgba(245, 158, 11, 0.35) 45%, transparent 72%);
  opacity: 0;
  transform: scale(0.4);
  pointer-events: none;
}
.ge-egg-cracking .ge-egg-img {
  animation: ge-shake-hit 0.24s ease-in-out infinite;
}
.ge-egg-cracking .ge-burst-rays,
.ge-egg-revealed .ge-burst-rays {
  opacity: 1;
  transform: scale(1.18);
  transition: transform 0.36s ease-out, opacity 0.3s ease;
}
.ge-egg-revealed .ge-egg-img {
  animation: ge-pop-open 0.42s ease-out forwards;
}
.ge-hammer {
  position: absolute;
  top: -16px;
  right: -4px;
  width: 58px;
  height: 58px;
  z-index: 5;
  object-fit: contain;
  transform-origin: 80% 80%;
  filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45));
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.16s ease;
}
.ge-egg-hover-hammer .ge-hammer {
  opacity: 0.92;
  animation: ge-hammer-idle 1.4s ease-in-out infinite;
}
.ge-egg-swinging .ge-hammer {
  opacity: 1;
  animation: ge-hammer-strike 0.32s ease-in-out infinite;
}
.ge-egg-pedestal {
  width: 82px;
  height: 16px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(253, 224, 71, 0.55) 0%, rgba(127, 29, 29, 0.65) 75%, transparent 100%);
  border: 1px solid rgba(253, 224, 71, 0.5);
  margin-top: -10px;
}
.ge-egg-tag {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(38, 8, 12, 0.78);
  border: 1px solid rgba(253, 224, 71, 0.55);
  color: #fef3c7;
  font-size: 10px;
  font-weight: 800;
  white-space: nowrap;
}
.ge-prize-float {
  position: absolute;
  top: -6px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 12px;
  background: rgba(255, 251, 235, 0.96);
  border: 2px solid #f59e0b;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
  animation: ge-prize-rise 0.42s ease-out forwards;
}
.ge-prize-float-thumb {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  object-fit: cover;
}
.ge-prize-float-name {
  font-size: 10px;
  font-weight: 900;
  color: #7f1d1d;
  max-width: 88px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@keyframes ge-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}
@keyframes ge-hammer-idle {
  0%, 100% { transform: rotate(12deg); }
  50% { transform: rotate(-6deg); }
}
@keyframes ge-hammer-strike {
  0% { transform: rotate(28deg); }
  45% { transform: rotate(-42deg) translate(-8px, 12px); }
  100% { transform: rotate(22deg); }
}
@keyframes ge-shake-hit {
  0%, 100% { transform: rotate(0deg) scale(1); }
  25% { transform: rotate(-7deg) scale(1.06); }
  75% { transform: rotate(7deg) scale(1.06); }
}
@keyframes ge-pop-open {
  0% { transform: scale(0.86); }
  65% { transform: scale(1.08); }
  100% { transform: scale(1); }
}
@keyframes ge-prize-rise {
  0% { opacity: 0; transform: translate(-50%, 16px) scale(0.8); }
  100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
}
`;

export interface GoldenEggView {
  applySkin(skin: GoldenEggSkinConfig): void;
  renderState(state: GoldenEggState): void;
  destroy(): void;
}

interface EggButtonRef {
  readonly index: number;
  readonly button: HTMLButtonElement;
  readonly img: HTMLImageElement;
  readonly fallback: HTMLDivElement;
  readonly hammer: HTMLImageElement;
  readonly tag: HTMLSpanElement;
  readonly prizeFloat: HTMLDivElement;
  readonly prizeThumb: HTMLImageElement;
  readonly prizeName: HTMLSpanElement;
  readonly onClick: () => void;
  readonly onImgError: () => void;
  readonly onHammerError: () => void;
  readonly onPrizeThumbError: () => void;
}

export function createGoldenEggView(options: {
  readonly container: HTMLElement;
  readonly eggCount: number;
  readonly initialSkin: GoldenEggSkinConfig;
  readonly initialState: GoldenEggState;
  readonly onSelectEgg: (eggIndex: number) => void;
}): GoldenEggView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;

  const stage = doc.createElement("div");
  stage.className = "ge-stage";
  stage.dataset["role"] = "golden-egg-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = EGG_STAGE_CSS;
  stage.appendChild(styleEl);

  const grid = doc.createElement("div");
  grid.className = "ge-grid";
  stage.appendChild(grid);

  const eggs: EggButtonRef[] = [];
  for (let i = 0; i < options.eggCount; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "ge-egg-btn";
    btn.dataset["role"] = "golden-egg-item";
    btn.dataset["eggIndex"] = String(i);
    btn.setAttribute("aria-label", `砸开第 ${i + 1} 号金蛋`);

    const visual = doc.createElement("div");
    visual.className = "ge-egg-visual";

    const rays = doc.createElement("div");
    rays.className = "ge-burst-rays";

    const img = doc.createElement("img");
    img.className = "ge-egg-img";
    img.alt = `金蛋 ${i + 1}`;
    img.draggable = false;

    const fallback = doc.createElement("div");
    fallback.className = "ge-egg-fallback";
    fallback.style.display = "none";

    const hammer = doc.createElement("img");
    hammer.className = "ge-hammer";
    hammer.alt = "";
    hammer.draggable = false;

    const prizeFloat = doc.createElement("div");
    prizeFloat.className = "ge-prize-float";
    const prizeThumb = doc.createElement("img");
    prizeThumb.className = "ge-prize-float-thumb";
    prizeThumb.alt = "";
    const prizeName = doc.createElement("span");
    prizeName.className = "ge-prize-float-name";
    prizeFloat.append(prizeThumb, prizeName);

    visual.append(rays, img, fallback, hammer, prizeFloat);

    const pedestal = doc.createElement("div");
    pedestal.className = "ge-egg-pedestal";

    const tag = doc.createElement("span");
    tag.className = "ge-egg-tag";
    tag.textContent = `金蛋 #${i + 1}`;

    btn.append(visual, pedestal, tag);

    const onClick = (): void => {
      options.onSelectEgg(i);
    };
    const onImgError = (): void => {
      img.style.display = "none";
      fallback.style.display = "block";
    };
    const onHammerError = (): void => {
      hammer.style.display = "none";
    };
    const onPrizeThumbError = (): void => {
      prizeThumb.style.display = "none";
    };
    btn.addEventListener("click", onClick);
    img.addEventListener("error", onImgError);
    hammer.addEventListener("error", onHammerError);
    prizeThumb.addEventListener("error", onPrizeThumbError);
    grid.appendChild(btn);

    eggs.push({
      index: i,
      button: btn,
      img,
      fallback,
      hammer,
      tag,
      prizeFloat,
      prizeThumb,
      prizeName,
      onClick,
      onImgError,
      onHammerError,
      onPrizeThumbError,
    });
  }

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

    const busy = state.kind === "requesting" || state.kind === "cracking";
    const activeIndex =
      state.kind === "idle" ? 1 : state.selectedEggIndex;

    for (const egg of eggs) {
      const isSelected = state.kind !== "idle" && state.selectedEggIndex === egg.index;
      const isCracking = state.kind === "cracking" && isSelected;
      const isRevealed = state.kind === "revealed" && isSelected;
      const showCrackedArt = isCracking || isRevealed;

      egg.button.disabled = busy;
      egg.button.style.opacity =
        busy && !isSelected ? "0.62" : state.kind === "revealed" && !isSelected ? "0.8" : "1";

      const classes = ["ge-egg-btn"];
      if (state.kind === "idle" && egg.index === activeIndex) {
        classes.push("ge-egg-hover-hammer");
      }
      if (isSelected && (state.kind === "requesting" || isCracking)) {
        classes.push("ge-egg-swinging");
      }
      if (isCracking) {
        classes.push("ge-egg-cracking");
      }
      if (isRevealed) {
        classes.push("ge-egg-revealed");
      }
      egg.button.className = classes.join(" ");

      const artUrl = showCrackedArt
        ? skin.eggCrackedImage || skin.eggImage
        : skin.eggImage;
      if (artUrl) {
        egg.img.style.display = "block";
        egg.fallback.style.display = "none";
        if (egg.img.getAttribute("src") !== artUrl) {
          egg.img.src = artUrl;
        }
      } else {
        egg.img.style.display = "none";
        egg.fallback.style.display = "block";
      }

      if (skin.hammerImage) {
        egg.hammer.style.display = "block";
        if (egg.hammer.getAttribute("src") !== skin.hammerImage) {
          egg.hammer.src = skin.hammerImage;
        }
      } else {
        egg.hammer.style.display = "none";
      }

      if (isRevealed && state.kind === "revealed") {
        const label =
          state.outcome.kind === "win"
            ? state.outcome.record.prizeName
            : state.outcome.prizeName;
        egg.tag.textContent = state.outcome.kind === "win" ? "中奖啦!" : "下次好运";
        egg.prizeName.textContent = label;
        if (state.outcome.kind === "win" && state.outcome.record.prizeImageUrl) {
          egg.prizeThumb.style.display = "block";
          egg.prizeThumb.src = state.outcome.record.prizeImageUrl;
        } else {
          egg.prizeThumb.style.display = "none";
        }
        egg.prizeFloat.style.display = "flex";
      } else {
        egg.tag.textContent =
          isSelected && busy ? "砸蛋中..." : `点击砸开 #${egg.index + 1}`;
        egg.prizeFloat.style.display = "none";
      }
    }
  };

  paint();

  return {
    applySkin(nextSkin: GoldenEggSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: GoldenEggState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      for (const egg of eggs) {
        egg.button.removeEventListener("click", egg.onClick);
        egg.img.removeEventListener("error", egg.onImgError);
        egg.hammer.removeEventListener("error", egg.onHammerError);
        egg.prizeThumb.removeEventListener("error", egg.onPrizeThumbError);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
