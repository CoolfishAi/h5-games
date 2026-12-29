import type { DrawOutcome } from "@h5-games/contract";
import { GRID_CELL_COUNT, type GridLotteryState } from "./controller.js";
import type { GridSkinConfig } from "./manifest.js";
import type { VariantBoardHandle } from "./view-nine-grid.js";

interface BlindBoxRef {
  readonly boxIndex: number;
  readonly button: HTMLButtonElement;
  readonly emblem: HTMLSpanElement;
  readonly title: HTMLSpanElement;
  readonly subtitle: HTMLSpanElement;
  readonly onClick: () => void;
}

function getOutcomeLabel(outcome: DrawOutcome): string {
  return outcome.kind === "win" ? outcome.record.prizeName : outcome.prizeName;
}

export function mountBlindBoxCells(options: {
  readonly doc: Document;
  readonly grid: HTMLDivElement;
  readonly onBoxSelect: (boxIndex: number) => void;
}): VariantBoardHandle {
  const { doc, grid, onBoxSelect } = options;
  const boxes: BlindBoxRef[] = [];

  for (let boxIndex = 0; boxIndex < GRID_CELL_COUNT; boxIndex += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "gl-btn";
    btn.dataset["role"] = "blind-box";
    btn.dataset["boxIndex"] = String(boxIndex);
    btn.setAttribute("aria-label", `神秘盲盒 ${boxIndex + 1}`);
    btn.style.display = "flex";
    btn.style.flexDirection = "column";
    btn.style.alignItems = "center";
    btn.style.justifyContent = "center";
    btn.style.gap = "4px";
    btn.style.padding = "6px 4px";
    btn.style.boxSizing = "border-box";
    btn.style.borderRadius = "14px";
    btn.style.border = "2px solid transparent";
    btn.style.cursor = "pointer";
    btn.style.touchAction = "manipulation";
    btn.style.overflow = "hidden";

    const emblem = doc.createElement("span");
    emblem.style.width = "30px";
    emblem.style.height = "30px";
    emblem.style.borderRadius = "999px";
    emblem.style.display = "flex";
    emblem.style.alignItems = "center";
    emblem.style.justifyContent = "center";
    emblem.style.fontSize = "15px";
    emblem.style.fontWeight = "800";

    const title = doc.createElement("span");
    title.style.fontSize = "11px";
    title.style.fontWeight = "700";
    title.style.lineHeight = "1.2";
    title.style.textAlign = "center";
    title.style.maxWidth = "100%";
    title.style.overflow = "hidden";
    title.style.display = "-webkit-box";
    title.style.webkitLineClamp = "2";
    title.style.webkitBoxOrient = "vertical";

    const subtitle = doc.createElement("span");
    subtitle.style.fontSize = "9px";
    subtitle.style.fontWeight = "600";
    subtitle.style.opacity = "0.92";

    btn.appendChild(emblem);
    btn.appendChild(title);
    btn.appendChild(subtitle);

    const onClick = (): void => {
      onBoxSelect(boxIndex);
    };
    btn.addEventListener("click", onClick);
    grid.appendChild(btn);

    boxes.push({ boxIndex, button: btn, emblem, title, subtitle, onClick });
  }

  return {
    paint(skin: GridSkinConfig, state: GridLotteryState): void {
      const busy = state.kind === "requesting" || state.kind === "animating";
      const selectedBox = state.kind === "idle" ? null : state.selectedBoxIndex;

      for (const box of boxes) {
        const isSelected = selectedBox === box.boxIndex;
        const isRevealed = state.kind === "revealed" && isSelected;

        box.button.disabled = busy;
        box.button.dataset["active"] = isSelected ? "true" : "false";
        box.button.dataset["revealed"] = isRevealed ? "true" : "false";
        box.button.style.cursor = busy ? "not-allowed" : "pointer";

        if (isRevealed) {
          const won = state.outcome.kind === "win";
          box.button.style.opacity = "1";
          box.button.style.background = skin.cellBg;
          box.button.style.borderColor = skin.activeGlowColor;
          box.button.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 20px ${skin.activeGlowColor}`;
          box.button.style.animation = "gl-reveal-pop 380ms ease-out";
          box.emblem.textContent = won ? "奖" : "运";
          box.emblem.style.backgroundColor = won
            ? skin.themePrimary
            : skin.accentColor;
          box.emblem.style.color = won ? "#FFFFFF" : "#4A1515";
          box.title.textContent = getOutcomeLabel(state.outcome);
          box.title.style.color = "#4A1515";
          box.subtitle.textContent = won ? "中奖啦" : "谢谢参与";
          box.subtitle.style.color = skin.themePrimary;
        } else if (isSelected && busy) {
          box.button.style.opacity = "1";
          box.button.style.background = `linear-gradient(150deg, ${skin.activeGlowColor} 0%, ${skin.themePrimary} 100%)`;
          box.button.style.borderColor = "#FFFFFF";
          box.button.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 18px ${skin.activeGlowColor}`;
          box.button.style.animation =
            state.kind === "animating"
              ? "gl-flip-open 600ms ease-in-out"
              : "gl-shake 360ms ease-in-out infinite";
          box.emblem.textContent = "开";
          box.emblem.style.backgroundColor = "#FFFFFF";
          box.emblem.style.color = skin.themePrimary;
          box.title.textContent = "开启中...";
          box.title.style.color = "#FFFFFF";
          box.subtitle.textContent = `盲盒 #${box.boxIndex + 1}`;
          box.subtitle.style.color = "#FFF7ED";
        } else {
          box.button.style.opacity = busy
            ? "0.58"
            : state.kind === "revealed"
              ? "0.82"
              : "1";
          box.button.style.background = `linear-gradient(150deg, ${skin.themePrimary} 0%, ${skin.themeBgTop} 100%)`;
          box.button.style.borderColor = skin.accentColor;
          box.button.style.boxShadow = "0 3px 0 rgba(0, 0, 0, 0.28)";
          box.button.style.animation = "none";
          box.emblem.textContent = "?";
          box.emblem.style.backgroundColor = skin.accentColor;
          box.emblem.style.color = "#4A1515";
          box.title.textContent = `盲盒 #${box.boxIndex + 1}`;
          box.title.style.color = "#FFFFFF";
          box.subtitle.textContent = "点击拆开";
          box.subtitle.style.color = skin.accentColor;
        }
      }
    },
    destroy(): void {
      for (const box of boxes) {
        box.button.removeEventListener("click", box.onClick);
      }
    },
  };
}
