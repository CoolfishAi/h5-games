import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { DiceBobingState } from "./controller.js";
import type { DiceBobingSkinConfig } from "./manifest.js";

const PIP_POSITIONS: Readonly<Record<number, readonly number[]>> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const BOBING_CSS = `
.db-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 6px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.db-bowl-btn {
  position: relative;
  width: 248px;
  height: 224px;
  border: none;
  background: transparent;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.db-bowl-btn:disabled {
  cursor: not-allowed;
}
.db-ceramic-fallback {
  position: absolute;
  width: 226px;
  height: 196px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 42%, #fffbeb 0%, #fef3c7 52%, #b91c1c 80%, #7f1d1d 100%);
  border: 5px solid var(--db-accent, #facc15);
  box-shadow:
    inset 0 12px 24px rgba(127, 29, 29, 0.35),
    0 14px 30px rgba(0, 0, 0, 0.55);
}
.db-bowl-img {
  position: absolute;
  width: 244px;
  height: 220px;
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 14px 20px rgba(0, 0, 0, 0.5));
  z-index: 1;
}
.db-dice-grid {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(3, 38px);
  gap: 9px;
  margin-top: -12px;
}
.db-die {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%);
  border: 1.5px solid #cbd5e1;
  box-shadow: 0 4px 8px rgba(15, 23, 42, 0.38), inset 0 -2px 4px rgba(148, 163, 184, 0.45);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  padding: 5px;
  box-sizing: border-box;
  align-items: center;
  justify-items: center;
}
.db-pip {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #1e293b;
  opacity: 0;
}
.db-pip-on {
  opacity: 1;
}
.db-pip-red {
  background: #dc2626;
}
.db-die-one .db-pip-on {
  width: 9px;
  height: 9px;
  background: #dc2626;
}
.db-rolling .db-die {
  animation: db-tumble 0.24s linear infinite;
}
.db-rolling .db-die:nth-child(2n) {
  animation-direction: reverse;
  animation-duration: 0.2s;
}
.db-result-bar {
  display: none;
  align-items: center;
  gap: 8px;
  padding: 5px 14px 5px 8px;
  border-radius: 999px;
  background: rgba(69, 10, 10, 0.9);
  border: 1.5px solid #fde047;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.45);
}
.db-rank-badge {
  padding: 2px 10px;
  border-radius: 999px;
  background: linear-gradient(135deg, #fde047, #f59e0b);
  color: #450a0a;
  font-size: 12px;
  font-weight: 900;
}
.db-prize-thumb {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  object-fit: cover;
  border: 1.5px solid #fde047;
}
.db-prize-name {
  font-size: 12px;
  font-weight: 800;
  color: #fef9c3;
}
@keyframes db-tumble {
  0% { transform: translate(0, 0) rotate(0deg); }
  25% { transform: translate(-6px, -9px) rotate(90deg); }
  50% { transform: translate(6px, -4px) rotate(180deg); }
  75% { transform: translate(-4px, 6px) rotate(270deg); }
  100% { transform: translate(0, 0) rotate(360deg); }
}
`;

export interface DiceBobingView {
  applySkin(skin: DiceBobingSkinConfig): void;
  renderState(state: DiceBobingState): void;
  destroy(): void;
}

interface DieRef {
  readonly root: HTMLDivElement;
  readonly pips: HTMLSpanElement[];
}

export function createDiceBobingView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: DiceBobingSkinConfig;
  readonly initialState: DiceBobingState;
  readonly onRollDice: () => void;
}): DiceBobingView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenPrizeUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "db-stage";
  stage.dataset["role"] = "dice-bobing-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = BOBING_CSS;
  stage.appendChild(styleEl);

  const resultBar = doc.createElement("div");
  resultBar.className = "db-result-bar";
  const rankBadge = doc.createElement("span");
  rankBadge.className = "db-rank-badge";
  const prizeThumb = doc.createElement("img");
  prizeThumb.className = "db-prize-thumb";
  prizeThumb.alt = "";
  const prizeName = doc.createElement("span");
  prizeName.className = "db-prize-name";

  const onPrizeThumbError = (): void => {
    const failedUrl = prizeThumb.getAttribute("src") ?? prizeThumb.src;
    if (failedUrl) {
      brokenPrizeUrls.add(failedUrl);
    }
    prizeThumb.style.display = "none";
  };
  prizeThumb.addEventListener("error", onPrizeThumbError);
  resultBar.append(rankBadge, prizeThumb, prizeName);

  const bowlBtn = doc.createElement("button");
  bowlBtn.type = "button";
  bowlBtn.className = "db-bowl-btn";
  bowlBtn.dataset["role"] = "dice-bobing-bowl";
  bowlBtn.setAttribute("aria-label", "点击博饼瓷碗掷骰子");

  const ceramicFallback = doc.createElement("div");
  ceramicFallback.className = "db-ceramic-fallback";

  const bowlImg = doc.createElement("img");
  bowlImg.className = "db-bowl-img";
  bowlImg.alt = "博饼瓷碗";
  bowlImg.draggable = false;

  const onBowlImgError = (): void => {
    bowlImg.style.display = "none";
  };
  bowlImg.addEventListener("error", onBowlImgError);

  const diceGrid = doc.createElement("div");
  diceGrid.className = "db-dice-grid";

  const diceRefs: DieRef[] = [];
  for (let i = 0; i < 6; i += 1) {
    const die = doc.createElement("div");
    die.className = "db-die";
    const pips: HTMLSpanElement[] = [];
    for (let p = 0; p < 9; p += 1) {
      const pip = doc.createElement("span");
      pip.className = "db-pip";
      die.appendChild(pip);
      pips.push(pip);
    }
    diceGrid.appendChild(die);
    diceRefs.push({ root: die, pips });
  }

  const onBowlClick = (): void => {
    options.onRollDice();
  };
  bowlBtn.addEventListener("click", onBowlClick);

  bowlBtn.append(ceramicFallback, bowlImg, diceGrid);
  stage.append(resultBar, bowlBtn);

  options.container.textContent = "";
  options.container.appendChild(stage);

  const paintDie = (ref: DieRef, value: number): void => {
    const activeSet = new Set(PIP_POSITIONS[value] ?? PIP_POSITIONS[4]);
    const isRed = value === 1 || value === 4;
    ref.root.className = value === 1 ? "db-die db-die-one" : "db-die";
    for (let p = 0; p < ref.pips.length; p += 1) {
      const pip = ref.pips[p]!;
      if (activeSet.has(p)) {
        pip.className = isRed ? "db-pip db-pip-on db-pip-red" : "db-pip db-pip-on";
      } else {
        pip.className = "db-pip";
      }
    }
  };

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
    stage.style.setProperty("--db-primary", skin.themePrimary);
    stage.style.setProperty("--db-accent", skin.accentColor);

    const busy = state.kind === "requesting" || state.kind === "rolling";
    bowlBtn.disabled = busy;
    bowlBtn.className = busy ? "db-bowl-btn db-rolling" : "db-bowl-btn";

    if (skin.bowlImage) {
      if (bowlImg.getAttribute("src") !== skin.bowlImage) {
        bowlImg.style.display = "block";
        bowlImg.src = skin.bowlImage;
      }
    } else {
      bowlImg.style.display = "none";
    }

    const diceValues =
      state.kind === "rolling" ? state.targetDice : state.dice;
    for (let i = 0; i < diceRefs.length; i += 1) {
      paintDie(diceRefs[i]!, diceValues[i] ?? 4);
    }

    if (state.kind === "revealed") {
      rankBadge.textContent = state.rankLabel;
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
      resultBar.style.display = "flex";
    } else {
      resultBar.style.display = "none";
    }
  };

  paint();

  return {
    applySkin(nextSkin: DiceBobingSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: DiceBobingState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      bowlBtn.removeEventListener("click", onBowlClick);
      bowlImg.removeEventListener("error", onBowlImgError);
      prizeThumb.removeEventListener("error", onPrizeThumbError);
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
