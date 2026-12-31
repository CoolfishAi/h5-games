import { bindSkinCssVars } from "@h5-games/dom-kit";
import { STROOP_COLORS, type ColorStroopState, type StroopColorId } from "./controller.js";
import type { ColorStroopSkinConfig } from "./manifest.js";

const COLOR_STROOP_CSS = `
.cs-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 12px 16px 20px;
  box-sizing: border-box;
  user-select: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.cs-prompt {
  padding: 6px 16px;
  border-radius: 999px;
  background: rgba(30, 27, 75, 0.9);
  border: 1.5px solid var(--cs-prompt, #ec4899);
  color: #fdf2f8;
  font-size: 14px;
  font-weight: 800;
  text-align: center;
}
.cs-card {
  width: 100%;
  max-width: 316px;
  height: 196px;
  border-radius: 26px;
  background: var(--cs-card-bg, #ffffff);
  border: 4px solid var(--cs-prompt, #ec4899);
  box-shadow: 0 16px 32px rgba(0, 0, 0, 0.36);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.cs-card-shake {
  animation: cs-shake 0.32s ease;
}
@keyframes cs-shake {
  0%, 100% { transform: translateX(0); }
  22% { transform: translateX(-8px); }
  48% { transform: translateX(8px); }
  75% { transform: translateX(-4px); }
}
.cs-word {
  font-size: 92px;
  line-height: 1;
  font-weight: 900;
  letter-spacing: 0.04em;
}
.cs-word-hint {
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
}
.cs-feedback {
  min-height: 26px;
  padding: 3px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  opacity: 0;
  transition: opacity 0.12s ease;
}
.cs-feedback-show { opacity: 1; }
.cs-feedback-correct {
  background: #16a34a;
  color: #fef9c3;
}
.cs-feedback-wrong {
  background: #dc2626;
  color: #fee2e2;
}
.cs-buttons {
  width: 100%;
  max-width: 332px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.cs-color-btn {
  height: 66px;
  border-radius: 18px;
  border: 2.5px solid rgba(255, 255, 255, 0.85);
  font-size: 20px;
  font-weight: 900;
  cursor: pointer;
  touch-action: manipulation;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  box-shadow: 0 6px 0 rgba(0, 0, 0, 0.28), 0 12px 18px rgba(0, 0, 0, 0.28);
  transition: transform 0.08s ease;
}
.cs-color-btn:active {
  transform: translateY(3px);
}
.cs-shape-badge {
  font-size: 22px;
  line-height: 1;
}
`;

export interface ColorStroopView {
  applySkin(skin: ColorStroopSkinConfig): void;
  renderState(state: ColorStroopState): void;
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

export function createColorStroopView(options: {
  readonly container: HTMLElement;
  readonly initialSkin: ColorStroopSkinConfig;
  readonly initialState: ColorStroopState;
  readonly onPickColor: (colorId: StroopColorId) => void;
}): ColorStroopView {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView ?? null;
  let skin = options.initialSkin;
  let state = options.initialState;

  const stage = doc.createElement("div");
  stage.className = "cs-stage";
  stage.dataset["role"] = "color-stroop-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = COLOR_STROOP_CSS;
  stage.appendChild(styleEl);

  const prompt = doc.createElement("div");
  prompt.className = "cs-prompt";
  prompt.dataset["role"] = "color-stroop-prompt";
  prompt.textContent = "请选择文字的【墨水颜色】!";

  const card = doc.createElement("div");
  card.className = "cs-card";
  card.dataset["role"] = "color-stroop-card";

  const word = doc.createElement("span");
  word.className = "cs-word";
  word.dataset["role"] = "color-stroop-word";

  const wordHint = doc.createElement("span");
  wordHint.className = "cs-word-hint";
  wordHint.textContent = "忽略字义 · 看墨色";
  card.append(word, wordHint);

  const feedbackEl = doc.createElement("div");
  feedbackEl.className = "cs-feedback";
  feedbackEl.setAttribute("role", "status");

  const buttons = doc.createElement("div");
  buttons.className = "cs-buttons";
  buttons.dataset["role"] = "color-stroop-options";

  const btnRefs: Array<{
    readonly btn: HTMLButtonElement;
    readonly colorId: StroopColorId;
    readonly onClick: () => void;
  }> = [];

  for (const spec of STROOP_COLORS) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "cs-color-btn";
    btn.dataset["role"] = "color-stroop-btn";
    btn.dataset["colorId"] = spec.id;
    btn.style.background = spec.ink;
    btn.style.color = spec.textColor;
    btn.setAttribute("aria-label", `${spec.label}色 ${spec.shapeName}`);

    const shapeSpan = doc.createElement("span");
    shapeSpan.className = "cs-shape-badge";
    shapeSpan.textContent = spec.shape;
    shapeSpan.setAttribute("aria-hidden", "true");

    const labelSpan = doc.createElement("span");
    labelSpan.textContent = spec.label;

    btn.append(shapeSpan, labelSpan);
    const onClick = (): void => {
      options.onPickColor(spec.id);
    };
    btn.addEventListener("click", onClick);
    btnRefs.push({ btn, colorId: spec.id, onClick });
    buttons.appendChild(btn);
  }

  stage.append(prompt, card, feedbackEl, buttons);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (state.status !== "running" || isEditableTarget(event.target)) {
      return;
    }
    const idx = Number.parseInt(event.key, 10) - 1;
    const spec = STROOP_COLORS[idx];
    if (spec) {
      event.preventDefault();
      options.onPickColor(spec.id);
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
    stage.style.setProperty("--cs-primary", skin.themePrimary);
    stage.style.setProperty("--cs-accent", skin.accentColor);
    stage.style.setProperty("--cs-card-bg", skin.cardBg);
    stage.style.setProperty("--cs-prompt", skin.promptAccent);

    card.className = state.shakeActive ? "cs-card cs-card-shake" : "cs-card";
    word.textContent = state.round.wordColor.label;
    word.style.color = state.round.inkColor.ink;

    if (state.feedback) {
      feedbackEl.textContent = state.feedback.text;
      feedbackEl.className = `cs-feedback cs-feedback-show cs-feedback-${state.feedback.kind}`;
    } else {
      feedbackEl.textContent = "";
      feedbackEl.className = "cs-feedback";
    }

    for (const ref of btnRefs) {
      ref.btn.disabled = state.status !== "running";
    }
  };

  paint();

  return {
    applySkin(nextSkin: ColorStroopSkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: ColorStroopState): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      win?.removeEventListener?.("keydown", onKeyDown);
      for (const ref of btnRefs) {
        ref.btn.removeEventListener("click", ref.onClick);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
