import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { IdiomChainState } from "./controller.js";
import type { IdiomChainSkinConfig } from "./manifest.js";

const IDIOM_CHAIN_CSS = `
.ic-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 12px 14px 18px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", serif;
}
.ic-crest-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.ic-badge-img {
  width: 40px;
  height: 40px;
  object-fit: contain;
  display: none;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.35));
}
.ic-badge-fallback {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--ic-primary, #b91c1c);
  border: 2px solid var(--ic-accent, #f59e0b);
  color: #fef3c7;
  font-size: 16px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}
.ic-prompt {
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(28, 25, 23, 0.84);
  border: 1.5px solid var(--ic-accent, #f59e0b);
  color: #fef3c7;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
}
.ic-idiom-board {
  width: 100%;
  max-width: 344px;
  padding: 18px 12px;
  border-radius: 20px;
  background: rgba(69, 10, 10, 0.78);
  border: 2px solid var(--ic-accent, #f59e0b);
  box-shadow: 0 12px 26px rgba(0, 0, 0, 0.38);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
.ic-idiom-board.ic-shake {
  animation: ic-shake-anim 0.34s ease;
}
@keyframes ic-shake-anim {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-8px); }
  45% { transform: translateX(8px); }
  70% { transform: translateX(-5px); }
}
.ic-porcelain-tile {
  aspect-ratio: 1 / 1;
  border-radius: 14px;
  background: var(--ic-tile-bg, #fef3c7);
  border: 2.5px solid #d97706;
  color: var(--ic-ink, #1e293b);
  font-size: 30px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.85), 0 5px 0 #92400e;
}
.ic-porcelain-blank {
  background: rgba(254, 243, 199, 0.24);
  border: 2.5px dashed var(--ic-accent, #f59e0b);
  color: #fde68a;
  box-shadow: none;
}
.ic-feedback-pill {
  min-height: 28px;
  padding: 4px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.14s ease;
}
.ic-feedback-show {
  opacity: 1;
}
.ic-feedback-correct {
  background: #15803d;
  border: 1px solid #86efac;
  color: #fef9c3;
}
.ic-feedback-wrong {
  background: #991b1b;
  border: 1px solid #fca5a5;
  color: #fee2e2;
}
.ic-candidates {
  width: 100%;
  max-width: 344px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.ic-cand-btn {
  height: 62px;
  border-radius: 14px;
  border: 2px solid var(--ic-accent, #f59e0b);
  background: var(--ic-tile-bg, #fef3c7);
  color: var(--ic-ink, #1e293b);
  font-size: 26px;
  font-weight: 900;
  cursor: pointer;
  touch-action: manipulation;
  box-shadow: 0 4px 0 #78350f, 0 8px 14px rgba(0, 0, 0, 0.28);
  transition: transform 0.08s ease;
}
.ic-cand-btn:active {
  transform: translateY(3px);
}
.ic-cand-wrong {
  background: #fee2e2;
  border-color: #ef4444;
  color: #991b1b;
}
.ic-stats-row {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #fde68a;
  font-size: 12px;
  font-weight: 800;
}
.ic-stat-chip {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(28, 25, 23, 0.8);
  border: 1px solid rgba(245, 158, 11, 0.45);
}
`;

export interface IdiomChainView {
  applySkin(skin: IdiomChainSkinConfig): void;
  renderState(state: IdiomChainState): void;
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

export function createIdiomChainView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: IdiomChainSkinConfig;
  readonly initialState: IdiomChainState;
  readonly onPickCandidate: (char: string) => void;
  readonly onPickIndex: (index: number) => void;
}): IdiomChainView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView ?? null;
  let skin = options.initialSkin;
  let state = options.initialState;
  const brokenBadgeUrls = new Set<string>();

  const stage = doc.createElement("div");
  stage.className = "ic-stage";
  stage.dataset["role"] = "idiom-chain-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = IDIOM_CHAIN_CSS;
  stage.appendChild(styleEl);

  const crestRow = doc.createElement("div");
  crestRow.className = "ic-crest-row";

  const badgeImg = doc.createElement("img");
  badgeImg.className = "ic-badge-img";
  badgeImg.alt = "";
  badgeImg.draggable = false;

  const badgeFallback = doc.createElement("span");
  badgeFallback.className = "ic-badge-fallback";
  badgeFallback.textContent = "福";

  const onBadgeError = (): void => {
    const failedUrl = badgeImg.getAttribute("src") ?? badgeImg.src;
    if (failedUrl) {
      brokenBadgeUrls.add(failedUrl);
    }
    badgeImg.style.display = "none";
    badgeFallback.style.display = "inline-flex";
  };
  badgeImg.addEventListener("error", onBadgeError);

  const prompt = doc.createElement("span");
  prompt.className = "ic-prompt";
  prompt.textContent = "选一字补全吉祥成语";

  crestRow.append(badgeImg, badgeFallback, prompt);

  const board = doc.createElement("div");
  board.className = "ic-idiom-board";
  board.dataset["role"] = "idiom-board";

  const idiomTiles: HTMLDivElement[] = [];
  for (let i = 0; i < 4; i += 1) {
    const tile = doc.createElement("div");
    tile.className = "ic-porcelain-tile";
    tile.dataset["role"] = "idiom-slot";
    tile.dataset["slotIndex"] = String(i);
    idiomTiles.push(tile);
    board.appendChild(tile);
  }

  const feedbackPill = doc.createElement("div");
  feedbackPill.className = "ic-feedback-pill";
  feedbackPill.dataset["role"] = "idiom-feedback";
  feedbackPill.setAttribute("role", "status");

  const candWrap = doc.createElement("div");
  candWrap.className = "ic-candidates";
  candWrap.dataset["role"] = "idiom-candidates";

  const candRefs: Array<{
    readonly btn: HTMLButtonElement;
    readonly onClick: () => void;
    currentChar: string;
  }> = [];

  for (let i = 0; i < 6; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "ic-cand-btn";
    btn.dataset["role"] = "idiom-candidate";
    btn.dataset["candidateIndex"] = String(i);
    const ref = {
      btn,
      currentChar: "",
      onClick: () => {
        if (ref.currentChar) {
          options.onPickCandidate(ref.currentChar);
        }
      },
    };
    btn.addEventListener("click", ref.onClick);
    candRefs.push(ref);
    candWrap.appendChild(btn);
  }

  const statsRow = doc.createElement("div");
  statsRow.className = "ic-stats-row";
  const solvedChip = doc.createElement("span");
  solvedChip.className = "ic-stat-chip";
  const comboChip = doc.createElement("span");
  comboChip.className = "ic-stat-chip";
  statsRow.append(solvedChip, comboChip);

  stage.append(crestRow, board, feedbackPill, candWrap, statsRow);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (state.status !== "running" || isEditableTarget(event.target)) {
      return;
    }
    const idx = Number.parseInt(event.key, 10) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < 6) {
      event.preventDefault();
      options.onPickIndex(idx);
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
    stage.style.setProperty("--ic-primary", skin.themePrimary);
    stage.style.setProperty("--ic-accent", skin.accentColor);
    stage.style.setProperty("--ic-tile-bg", skin.tileBg);
    stage.style.setProperty("--ic-ink", skin.inkColor);

    if (skin.badgeImage && !brokenBadgeUrls.has(skin.badgeImage)) {
      if (badgeImg.getAttribute("src") !== skin.badgeImage) {
        badgeImg.style.display = "inline-block";
        badgeFallback.style.display = "none";
        badgeImg.src = skin.badgeImage;
      }
    } else {
      badgeImg.style.display = "none";
      badgeFallback.style.display = "inline-flex";
    }

    board.className = state.shakeActive
      ? "ic-idiom-board ic-shake"
      : "ic-idiom-board";

    for (let i = 0; i < 4; i += 1) {
      const tile = idiomTiles[i]!;
      const isBlank = i === state.round.blankIndex;
      tile.className = isBlank
        ? "ic-porcelain-tile ic-porcelain-blank"
        : "ic-porcelain-tile";
      tile.textContent = isBlank ? "？" : (state.round.chars[i] ?? "");
      tile.setAttribute(
        "aria-label",
        isBlank ? "待填汉字位置" : `成语第 ${i + 1} 字 ${state.round.chars[i] ?? ""}`,
      );
    }

    if (state.feedback) {
      feedbackPill.textContent = state.feedback.text;
      feedbackPill.className =
        state.feedback.kind === "correct"
          ? "ic-feedback-pill ic-feedback-show ic-feedback-correct"
          : "ic-feedback-pill ic-feedback-show ic-feedback-wrong";
    } else {
      feedbackPill.textContent = "";
      feedbackPill.className = "ic-feedback-pill";
    }

    for (let i = 0; i < 6; i += 1) {
      const ref = candRefs[i]!;
      const ch = state.round.candidates[i] ?? "";
      ref.currentChar = ch;
      ref.btn.textContent = ch;
      ref.btn.disabled = state.status !== "running";
      const isWrong =
        state.feedback?.kind === "wrong" && state.feedback.wrongChar === ch;
      ref.btn.className = isWrong ? "ic-cand-btn ic-cand-wrong" : "ic-cand-btn";
      ref.btn.setAttribute("aria-label", `选择候选字 ${ch}`);
    }

    solvedChip.textContent = `已答对 ${state.solvedCount} 题`;
    comboChip.textContent = `连击 ${state.combo}`;
  };

  paint();

  return {
    applySkin(nextSkin: IdiomChainSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: IdiomChainState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      win?.removeEventListener?.("keydown", onKeyDown);
      badgeImg.removeEventListener("error", onBadgeError);
      for (const ref of candRefs) {
        ref.btn.removeEventListener("click", ref.onClick);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
