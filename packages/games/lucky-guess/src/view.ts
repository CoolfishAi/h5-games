import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { GuessDirection, LuckyGuessState, PlayingCard } from "./controller.js";
import type { LuckyGuessSkinConfig } from "./manifest.js";

const LUCKY_GUESS_CSS = `
.lg-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 12px 14px 20px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.lg-prompt {
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(17, 24, 39, 0.88);
  border: 1.5px solid var(--lg-table-accent, #facc15);
  color: #fef9c3;
  font-size: 13px;
  font-weight: 800;
}
.lg-table {
  width: 100%;
  max-width: 344px;
  padding: 18px 14px;
  border-radius: 26px;
  background: rgba(6, 78, 59, 0.86);
  border: 3px solid var(--lg-table-accent, #facc15);
  box-shadow: 0 16px 32px rgba(0, 0, 0, 0.44);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  box-sizing: border-box;
}
.lg-card-slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.lg-slot-label {
  font-size: 11px;
  font-weight: 800;
  color: #fde68a;
}
.lg-card-face {
  position: relative;
  width: 126px;
  height: 176px;
  border-radius: 16px;
  background: linear-gradient(180deg, #fffdf7 0%, #f8fafc 100%);
  border: 2.5px solid var(--lg-table-accent, #facc15);
  box-shadow: 0 10px 22px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}
.lg-card-red { color: #b91c1c; }
.lg-card-black { color: #111827; }
.lg-corner-top {
  position: absolute;
  top: 8px;
  left: 10px;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.05;
}
.lg-corner-bot {
  position: absolute;
  bottom: 8px;
  right: 10px;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.05;
  transform: rotate(180deg);
}
.lg-center-rank {
  font-size: 46px;
  font-weight: 900;
  line-height: 1;
}
.lg-center-suit {
  font-size: 32px;
  line-height: 1.1;
}
.lg-flip-scene {
  width: 126px;
  height: 176px;
  perspective: 800px;
}
.lg-flip-inner {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 0.34s cubic-bezier(0.22, 1.25, 0.36, 1);
}
.lg-flip-inner.lg-is-revealed {
  transform: rotateY(180deg);
}
.lg-flip-back,
.lg-flip-front {
  position: absolute;
  inset: 0;
  border-radius: 16px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
}
.lg-flip-back {
  border: 2.5px solid var(--lg-table-accent, #facc15);
  background: radial-gradient(circle at 50% 45%, #b91c1c 0%, #450a0a 100%);
  box-shadow: 0 10px 22px rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
}
.lg-card-back-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: none;
}
.lg-card-back-fallback {
  width: calc(100% - 14px);
  height: calc(100% - 14px);
  border-radius: 10px;
  border: 2px dashed rgba(250, 204, 21, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  color: #facc15;
}
.lg-flip-front {
  transform: rotateY(180deg);
}
.lg-vs {
  font-size: 16px;
  font-weight: 900;
  color: var(--lg-table-accent, #facc15);
}
.lg-feedback {
  min-height: 28px;
  padding: 4px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  opacity: 0;
  transition: opacity 0.12s ease;
}
.lg-feedback-show { opacity: 1; }
.lg-feedback-win {
  background: #16a34a;
  color: #fef9c3;
}
.lg-feedback-tie {
  background: #d97706;
  color: #fffbeb;
}
.lg-feedback-miss {
  background: #dc2626;
  color: #fee2e2;
}
.lg-actions {
  width: 100%;
  max-width: 334px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.lg-guess-btn {
  height: 58px;
  border-radius: 999px;
  border: 2px solid var(--lg-table-accent, #facc15);
  font-size: 18px;
  font-weight: 900;
  cursor: pointer;
  touch-action: manipulation;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-shadow: 0 5px 0 rgba(0, 0, 0, 0.38), 0 10px 18px rgba(0, 0, 0, 0.3);
  transition: transform 0.08s ease;
}
.lg-guess-btn:active {
  transform: translateY(3px);
}
.lg-guess-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.lg-btn-higher {
  background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%);
  color: #fffbeb;
}
.lg-btn-lower {
  background: linear-gradient(180deg, #991b1b 0%, #450a0a 100%);
  color: #fef3c7;
}
`;

export interface LuckyGuessView {
  applySkin(skin: LuckyGuessSkinConfig): void;
  renderState(state: LuckyGuessState): void;
  destroy(): void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }
  if ("isContentEditable" in target && Boolean(target.isContentEditable)) {
    return true;
  }
  if ("tagName" in target && typeof target.tagName === "string") {
    const tag = target.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }
  return false;
}

function createCardFace(doc: Document): {
  readonly root: HTMLDivElement;
  readonly update: (card: PlayingCard | null) => void;
} {
  const root = doc.createElement("div");
  root.className = "lg-card-face lg-card-black";

  const cornerTop = doc.createElement("span");
  cornerTop.className = "lg-corner-top";
  const centerRank = doc.createElement("span");
  centerRank.className = "lg-center-rank";
  const centerSuit = doc.createElement("span");
  centerSuit.className = "lg-center-suit";
  const cornerBot = doc.createElement("span");
  cornerBot.className = "lg-corner-bot";

  root.append(cornerTop, centerRank, centerSuit, cornerBot);

  return {
    root,
    update(card: PlayingCard | null): void {
      if (!card) {
        cornerTop.textContent = "";
        centerRank.textContent = "?";
        centerSuit.textContent = "";
        cornerBot.textContent = "";
        return;
      }
      root.className = card.isRed
        ? "lg-card-face lg-card-red"
        : "lg-card-face lg-card-black";
      cornerTop.textContent = `${card.label}${card.suitSymbol}`;
      centerRank.textContent = card.label;
      centerSuit.textContent = card.suitSymbol;
      cornerBot.textContent = `${card.label}${card.suitSymbol}`;
    },
  };
}

export function createLuckyGuessView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: LuckyGuessSkinConfig;
  readonly initialState: LuckyGuessState;
  readonly onGuess: (direction: GuessDirection) => void;
}): LuckyGuessView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView ?? null;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenBackUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "lg-stage";
  stage.dataset["role"] = "lucky-guess-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = LUCKY_GUESS_CSS;
  stage.appendChild(styleEl);

  const prompt = doc.createElement("span");
  prompt.className = "lg-prompt";
  prompt.textContent = "预测暗牌点数：2 最小 · A 最大";

  const table = doc.createElement("div");
  table.className = "lg-table";

  const currentSlot = doc.createElement("div");
  currentSlot.className = "lg-card-slot";
  const currentFace = createCardFace(doc);
  currentFace.root.dataset["role"] = "lucky-guess-current";
  const currentLabel = doc.createElement("span");
  currentLabel.className = "lg-slot-label";
  currentLabel.textContent = "当前明牌";
  currentSlot.append(currentFace.root, currentLabel);

  const vs = doc.createElement("span");
  vs.className = "lg-vs";
  vs.textContent = "VS";

  const mysterySlot = doc.createElement("div");
  mysterySlot.className = "lg-card-slot";
  const flipScene = doc.createElement("div");
  flipScene.className = "lg-flip-scene";
  const flipInner = doc.createElement("div");
  flipInner.className = "lg-flip-inner";
  flipInner.dataset["role"] = "lucky-guess-flip";

  const flipBack = doc.createElement("div");
  flipBack.className = "lg-flip-back";
  const backImg = doc.createElement("img");
  backImg.className = "lg-card-back-img";
  backImg.alt = "";
  backImg.draggable = false;
  const backFallback = doc.createElement("div");
  backFallback.className = "lg-card-back-fallback";
  backFallback.textContent = "♦";

  const onBackError = (): void => {
    const failedUrl = backImg.getAttribute("src") ?? backImg.src;
    if (failedUrl) {
      brokenBackUrls.add(failedUrl);
    }
    backImg.style.display = "none";
    backFallback.style.display = "flex";
  };
  backImg.addEventListener("error", onBackError);
  flipBack.append(backImg, backFallback);

  const flipFront = doc.createElement("div");
  flipFront.className = "lg-flip-front";
  const revealedFace = createCardFace(doc);
  revealedFace.root.dataset["role"] = "lucky-guess-revealed";
  flipFront.appendChild(revealedFace.root);

  flipInner.append(flipBack, flipFront);
  flipScene.appendChild(flipInner);

  const mysteryLabel = doc.createElement("span");
  mysteryLabel.className = "lg-slot-label";
  mysteryLabel.textContent = "下一张牌";
  mysterySlot.append(flipScene, mysteryLabel);

  table.append(currentSlot, vs, mysterySlot);

  const feedbackEl = doc.createElement("div");
  feedbackEl.className = "lg-feedback";
  feedbackEl.setAttribute("role", "status");

  const actions = doc.createElement("div");
  actions.className = "lg-actions";

  const higherBtn = doc.createElement("button");
  higherBtn.type = "button";
  higherBtn.className = "lg-guess-btn lg-btn-higher";
  higherBtn.dataset["role"] = "lucky-guess-higher";
  higherBtn.textContent = "▲ 猜更大";
  higherBtn.setAttribute("aria-label", "猜下一张牌更大");

  const lowerBtn = doc.createElement("button");
  lowerBtn.type = "button";
  lowerBtn.className = "lg-guess-btn lg-btn-lower";
  lowerBtn.dataset["role"] = "lucky-guess-lower";
  lowerBtn.textContent = "▼ 猜更小";
  lowerBtn.setAttribute("aria-label", "猜下一张牌更小");

  const onHigher = (): void => options.onGuess("higher");
  const onLower = (): void => options.onGuess("lower");
  higherBtn.addEventListener("click", onHigher);
  lowerBtn.addEventListener("click", onLower);
  actions.append(higherBtn, lowerBtn);

  stage.append(prompt, table, feedbackEl, actions);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (state.status !== "running" || isEditableTarget(event.target)) {
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      options.onGuess("higher");
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      options.onGuess("lower");
    }
  };
  win?.addEventListener?.("keydown", onKeyDown);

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
    stage.style.setProperty("--lg-primary", skin.themePrimary);
    stage.style.setProperty("--lg-accent", skin.accentColor);
    stage.style.setProperty("--lg-table-accent", skin.tableAccent);

    if (skin.cardBackImage && !brokenBackUrls.has(skin.cardBackImage)) {
      if (backImg.getAttribute("src") !== skin.cardBackImage) {
        backImg.style.display = "block";
        backFallback.style.display = "none";
        backImg.src = skin.cardBackImage;
      }
    } else {
      backImg.style.display = "none";
      backFallback.style.display = "flex";
    }

    currentFace.update(state.currentCard);
    revealedFace.update(state.revealedCard);
    flipInner.className = state.isRevealing
      ? "lg-flip-inner lg-is-revealed"
      : "lg-flip-inner";

    if (state.feedback) {
      feedbackEl.textContent = state.feedback.text;
      feedbackEl.className = `lg-feedback lg-feedback-show lg-feedback-${state.feedback.kind}`;
    } else {
      feedbackEl.textContent = "";
      feedbackEl.className = "lg-feedback";
    }

    const disableGuess = state.status !== "running" || state.isRevealing;
    higherBtn.disabled = disableGuess;
    lowerBtn.disabled = disableGuess;
  };

  paint();

  return {
    applySkin(nextSkin: LuckyGuessSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: LuckyGuessState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      win?.removeEventListener?.("keydown", onKeyDown);
      backImg.removeEventListener("error", onBackError);
      higherBtn.removeEventListener("click", onHigher);
      lowerBtn.removeEventListener("click", onLower);
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
