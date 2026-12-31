import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { FlipCardState } from "./controller.js";
import type { FlipCardSkinConfig } from "./manifest.js";

const FLIP_CARD_CSS = `
.fc-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  box-sizing: border-box;
  border-radius: 20px;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
}
.fc-stage *, .fc-stage *::before, .fc-stage *::after { box-sizing: border-box; }
.fc-grid {
  width: 100%;
  max-width: 344px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.fc-card-btn {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border: none;
  padding: 0;
  background: transparent;
  perspective: 900px;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.16s ease, opacity 0.2s ease;
}
.fc-card-btn:hover:not(:disabled) { transform: translateY(-4px) scale(1.03); }
.fc-card-btn:disabled { cursor: default; }
.fc-card-inner {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 0.62s cubic-bezier(0.22, 1, 0.36, 1);
  border-radius: 14px;
}
.fc-card-flipped .fc-card-inner {
  transform: rotateY(180deg);
}
.fc-card-requesting .fc-card-inner {
  animation: fc-pulse 0.55s ease-in-out infinite;
}
.fc-face {
  position: absolute;
  inset: 0;
  border-radius: 14px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
  border: 2px solid var(--fc-accent, #f59e0b);
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.42);
}
.fc-back {
  background: linear-gradient(150deg, var(--fc-primary, #0d9488) 0%, #0f172a 100%);
  background-size: cover;
  background-position: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding: 6px;
}
.fc-back-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(9, 26, 34, 0.78);
  border: 1px solid rgba(253, 224, 71, 0.65);
  color: #fde68a;
  font-size: 10px;
  font-weight: 800;
}
.fc-front {
  transform: rotateY(180deg);
  background: var(--fc-front-bg, #fffbeb);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 6px;
  text-align: center;
}
.fc-front-win {
  box-shadow: 0 0 0 3px var(--fc-accent, #f59e0b), 0 0 24px rgba(251, 191, 36, 0.75);
}
.fc-front-thumb {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  object-fit: cover;
  border: 2px solid var(--fc-accent, #f59e0b);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.22);
}
.fc-front-emblem {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(245, 158, 11, 0.2);
  border: 1.5px solid var(--fc-accent, #f59e0b);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}
.fc-front-title {
  font-size: 11px;
  font-weight: 900;
  color: #0f172a;
  line-height: 1.2;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fc-front-tag {
  font-size: 9px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--fc-primary, #0d9488);
  color: #ffffff;
}
@keyframes fc-pulse {
  0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(253, 224, 71, 0.6); }
  50% { transform: scale(1.05); box-shadow: 0 0 0 6px rgba(253, 224, 71, 0); }
}
`;

function toCssUrl(url: string): string {
  const escaped = url.replace(/["'()\\\r\n]/g, (ch) => encodeURIComponent(ch));
  return `url("${escaped}")`;
}

export interface FlipCardView {
  applySkin(skin: FlipCardSkinConfig): void;
  renderState(state: FlipCardState): void;
  destroy(): void;
}

interface CardRef {
  readonly index: number;
  readonly button: HTMLButtonElement;
  readonly back: HTMLDivElement;
  readonly backBadge: HTMLSpanElement;
  readonly front: HTMLDivElement;
  readonly thumb: HTMLImageElement;
  readonly emblem: HTMLSpanElement;
  readonly title: HTMLSpanElement;
  readonly tag: HTMLSpanElement;
  readonly onClick: () => void;
  readonly onThumbError: () => void;
}

export function createFlipCardView(options: {
  readonly container: HTMLElement;
  readonly cardCount: 6 | 9;
  readonly initialSkin: FlipCardSkinConfig;
  readonly initialState: FlipCardState;
  readonly onSelectCard: (cardIndex: number) => void;
}): FlipCardView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let state = options.initialState;

  const stage = doc.createElement("div");
  stage.className = "fc-stage";
  stage.dataset["role"] = "flip-card-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = FLIP_CARD_CSS;
  stage.appendChild(styleEl);

  const grid = doc.createElement("div");
  grid.className = "fc-grid";
  stage.appendChild(grid);

  const cards: CardRef[] = [];
  for (let i = 0; i < options.cardCount; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "fc-card-btn";
    btn.dataset["role"] = "flip-card-item";
    btn.dataset["cardIndex"] = String(i);
    btn.setAttribute("aria-label", `翻开第 ${i + 1} 张幸运牌`);

    const inner = doc.createElement("div");
    inner.className = "fc-card-inner";

    const back = doc.createElement("div");
    back.className = "fc-face fc-back";
    const backBadge = doc.createElement("span");
    backBadge.className = "fc-back-badge";
    backBadge.textContent = `福牌 #${i + 1}`;
    back.appendChild(backBadge);

    const front = doc.createElement("div");
    front.className = "fc-face fc-front";
    const thumb = doc.createElement("img");
    thumb.className = "fc-front-thumb";
    thumb.alt = "";
    thumb.style.display = "none";

    const emblem = doc.createElement("span");
    emblem.className = "fc-front-emblem";
    emblem.textContent = "✨";

    const title = doc.createElement("span");
    title.className = "fc-front-title";

    const tag = doc.createElement("span");
    tag.className = "fc-front-tag";

    front.append(thumb, emblem, title, tag);
    inner.append(back, front);
    btn.appendChild(inner);

    const onClick = (): void => {
      options.onSelectCard(i);
    };
    const onThumbError = (): void => {
      thumb.style.display = "none";
      emblem.style.display = "inline-flex";
    };
    btn.addEventListener("click", onClick);
    thumb.addEventListener("error", onThumbError);
    grid.appendChild(btn);

    cards.push({
      index: i,
      button: btn,
      back,
      backBadge,
      front,
      thumb,
      emblem,
      title,
      tag,
      onClick,
      onThumbError,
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
      cardFrontBg: skin.cardFrontBg,
    });
    const hasBg = skin.bgImage.trim().length > 0;
    stage.style.background = hasBg
      ? "transparent"
      : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
    stage.style.setProperty("--fc-primary", skin.themePrimary);
    stage.style.setProperty("--fc-accent", skin.accentColor);
    stage.style.setProperty("--fc-front-bg", skin.cardFrontBg);

    const busy = state.kind === "requesting" || state.kind === "flipping";
    const backCss = skin.cardBackImage ? toCssUrl(skin.cardBackImage) : "";

    for (const card of cards) {
      const isSelected =
        state.kind !== "idle" && state.selectedCardIndex === card.index;
      const isFlipped =
        isSelected && (state.kind === "flipping" || state.kind === "revealed");

      card.button.disabled = busy;
      card.button.style.opacity =
        busy && !isSelected ? "0.62" : state.kind === "revealed" && !isSelected ? "0.78" : "1";

      const cls = ["fc-card-btn"];
      if (isSelected && state.kind === "requesting") {
        cls.push("fc-card-requesting");
      }
      if (isFlipped) {
        cls.push("fc-card-flipped");
      }
      card.button.className = cls.join(" ");

      if (backCss) {
        card.back.style.backgroundImage = backCss;
      } else {
        card.back.style.backgroundImage = "";
      }
      card.backBadge.textContent =
        isSelected && state.kind === "requesting"
          ? "翻牌中..."
          : `福牌 #${card.index + 1}`;

      if (isFlipped && (state.kind === "flipping" || state.kind === "revealed")) {
        if (state.outcome.kind === "win") {
          card.front.className = "fc-face fc-front fc-front-win";
          card.title.textContent = state.outcome.record.prizeName;
          card.tag.textContent = "恭喜翻中";
          if (state.outcome.record.prizeImageUrl) {
            card.thumb.src = state.outcome.record.prizeImageUrl;
            card.thumb.style.display = "block";
            card.emblem.style.display = "none";
          } else {
            card.thumb.style.display = "none";
            card.emblem.style.display = "inline-flex";
          }
        } else {
          card.front.className = "fc-face fc-front";
          card.title.textContent = state.outcome.prizeName;
          card.tag.textContent = "好运常伴";
          card.thumb.style.display = "none";
          card.emblem.style.display = "inline-flex";
        }
      } else {
        card.front.className = "fc-face fc-front";
      }
    }
  };

  paint();

  return {
    applySkin(nextSkin: FlipCardSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: FlipCardState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      for (const card of cards) {
        card.button.removeEventListener("click", card.onClick);
        card.thumb.removeEventListener("error", card.onThumbError);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
