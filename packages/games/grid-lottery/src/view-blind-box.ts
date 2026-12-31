import type { DrawOutcome } from "@h5-games/contract";
import { GRID_CELL_COUNT, type GridLotteryState } from "./controller.js";
import {
  resolveGridSubtitleColor,
  resolveGridSurfaceInk,
  withHexAlpha,
  type GridSkinConfig,
} from "./manifest.js";
import type { VariantBoardHandle } from "./view-nine-grid.js";

interface BlindBoxRef {
  readonly boxIndex: number;
  readonly button: HTMLButtonElement;
  readonly cornerPill: HTMLSpanElement;
  readonly statusBadge: HTMLSpanElement;
  readonly emblem: HTMLSpanElement;
  readonly title: HTMLSpanElement;
  readonly subtitle: HTMLSpanElement;
  readonly onClick: () => void;
}

function getOutcomeLabel(outcome: DrawOutcome): string {
  return outcome.kind === "win" ? outcome.record.prizeName : outcome.prizeName;
}

export function resolveBlindBoxRevealImageUrl(
  outcome: DrawOutcome,
): string | null {
  if (outcome.kind !== "win") {
    return null;
  }
  const url = outcome.record.prizeImageUrl.trim();
  return url.length > 0 ? url : null;
}

function toSafeCssUrl(url: string): string {
  const escaped = url.replace(/["'()\\\r\n]/g, (ch) => encodeURIComponent(ch));
  return `url("${escaped}")`;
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
    btn.style.position = "relative";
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

    const cornerPill = doc.createElement("span");
    cornerPill.dataset["role"] = "box-number-pill";
    cornerPill.textContent = `#${boxIndex + 1}`;
    cornerPill.style.position = "absolute";
    cornerPill.style.top = "5px";
    cornerPill.style.left = "5px";
    cornerPill.style.zIndex = "2";
    cornerPill.style.display = "none";
    cornerPill.style.alignItems = "center";
    cornerPill.style.justifyContent = "center";
    cornerPill.style.padding = "2px 6px";
    cornerPill.style.borderRadius = "999px";
    cornerPill.style.fontSize = "10px";
    cornerPill.style.fontWeight = "800";
    cornerPill.style.lineHeight = "1.2";
    cornerPill.style.letterSpacing = "0.02em";
    cornerPill.style.background = "rgba(22, 12, 6, 0.62)";
    cornerPill.style.border = "1px solid rgba(255, 214, 102, 0.85)";
    cornerPill.style.color = "#FFE58F";
    cornerPill.style.boxShadow = "0 2px 6px rgba(0, 0, 0, 0.34)";
    cornerPill.style.pointerEvents = "none";

    const statusBadge = doc.createElement("span");
    statusBadge.dataset["role"] = "box-status-badge";
    statusBadge.textContent = "开启中...";
    statusBadge.style.position = "absolute";
    statusBadge.style.left = "50%";
    statusBadge.style.bottom = "6px";
    statusBadge.style.transform = "translateX(-50%)";
    statusBadge.style.zIndex = "2";
    statusBadge.style.display = "none";
    statusBadge.style.padding = "2px 8px";
    statusBadge.style.borderRadius = "999px";
    statusBadge.style.fontSize = "10px";
    statusBadge.style.fontWeight = "800";
    statusBadge.style.whiteSpace = "nowrap";
    statusBadge.style.background = "rgba(18, 10, 6, 0.72)";
    statusBadge.style.border = "1px solid rgba(255, 255, 255, 0.6)";
    statusBadge.style.color = "#FFFDF5";
    statusBadge.style.pointerEvents = "none";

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

    btn.appendChild(cornerPill);
    btn.appendChild(statusBadge);
    btn.appendChild(emblem);
    btn.appendChild(title);
    btn.appendChild(subtitle);

    const onClick = (): void => {
      onBoxSelect(boxIndex);
    };
    btn.addEventListener("click", onClick);
    grid.appendChild(btn);

    boxes.push({
      boxIndex,
      button: btn,
      cornerPill,
      statusBadge,
      emblem,
      title,
      subtitle,
      onClick,
    });
  }

  return {
    paint(skin: GridSkinConfig, state: GridLotteryState): void {
      const busy = state.kind === "requesting" || state.kind === "animating";
      const selectedBox = state.kind === "idle" ? null : state.selectedBoxIndex;
      const hasBoxImage = skin.boxImage.length > 0;
      const artCssUrl = hasBoxImage ? toSafeCssUrl(skin.boxImage) : "";
      const cellInk = resolveGridSurfaceInk(skin.cellBg);
      const primaryInk = resolveGridSurfaceInk(skin.themePrimary);
      const accentInk = resolveGridSurfaceInk(skin.accentColor);
      const revealedSubtitleColor = resolveGridSubtitleColor(
        skin.themePrimary,
        skin.accentColor,
        skin.cellBg,
      );

      for (const box of boxes) {
        const isSelected = selectedBox === box.boxIndex;
        const isRevealed = state.kind === "revealed" && isSelected;

        box.button.disabled = busy;
        box.button.dataset["active"] = isSelected ? "true" : "false";
        box.button.dataset["revealed"] = isRevealed ? "true" : "false";
        box.button.style.cursor = busy ? "not-allowed" : "pointer";
        box.button.style.setProperty("--gl-glow", skin.activeGlowColor);

        if (isRevealed) {
          const won = state.outcome.kind === "win";
          box.button.className = "gl-btn";
          box.button.dataset["hasArt"] = "false";
          box.button.style.opacity = "1";
          box.button.style.background = skin.cellBg;
          box.button.style.backgroundImage = "none";
          box.button.style.borderColor = skin.activeGlowColor;
          box.button.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 20px ${skin.activeGlowColor}`;
          box.button.style.animation = hasBoxImage
            ? "gl-reveal-flip 460ms ease-out"
            : "gl-reveal-pop 380ms ease-out";

          box.cornerPill.style.display = "none";
          box.statusBadge.style.display = "none";
          box.emblem.style.display = "flex";
          box.title.style.display = "-webkit-box";
          box.subtitle.style.display = "inline";

          box.emblem.style.backgroundColor = won
            ? skin.themePrimary
            : skin.accentColor;
          box.emblem.style.color = won
            ? primaryInk.textColor
            : accentInk.textColor;
          box.emblem.style.overflow = "hidden";
          const revealThumbUrl = resolveBlindBoxRevealImageUrl(state.outcome);
          if (revealThumbUrl) {
            box.emblem.textContent = "";
            const img = doc.createElement("img");
            img.src = revealThumbUrl;
            img.alt = getOutcomeLabel(state.outcome);
            img.style.width = "100%";
            img.style.height = "100%";
            img.style.objectFit = "cover";
            img.style.pointerEvents = "none";
            img.addEventListener("error", () => {
              box.emblem.textContent = won ? "奖" : "运";
            });
            box.emblem.appendChild(img);
          } else {
            box.emblem.textContent = won ? "奖" : "运";
          }
          box.title.textContent = getOutcomeLabel(state.outcome);
          box.title.style.color = cellInk.textColor;
          box.title.style.textShadow = cellInk.textShadow;
          box.subtitle.textContent = won ? "中奖啦" : "谢谢参与";
          box.subtitle.style.color = revealedSubtitleColor;
        } else if (isSelected && busy) {
          box.button.style.opacity = "1";
          box.button.style.animation =
            state.kind === "animating"
              ? "gl-flip-open 600ms ease-in-out"
              : "gl-shake 360ms ease-in-out infinite";

          if (hasBoxImage) {
            box.button.className = "gl-btn gl-blind-box-art";
            box.button.dataset["hasArt"] = "true";
            box.button.style.background = "";
            box.button.style.backgroundColor = skin.themeBgTop;
            box.button.style.backgroundImage = artCssUrl;
            box.button.style.backgroundSize = "cover";
            box.button.style.backgroundPosition = "center";
            box.button.style.backgroundRepeat = "no-repeat";
            box.button.style.borderColor = "#FFFFFF";
            box.button.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 22px ${skin.activeGlowColor}, 0 0 32px ${withHexAlpha(skin.activeGlowColor, "99")}`;

            box.cornerPill.style.display = "inline-flex";
            box.statusBadge.style.display = "inline-flex";
            box.emblem.style.display = "none";
            box.title.style.display = "none";
            box.subtitle.style.display = "none";
          } else {
            box.button.className = "gl-btn";
            box.button.dataset["hasArt"] = "false";
            box.button.style.background = `linear-gradient(150deg, ${skin.activeGlowColor} 0%, ${skin.themePrimary} 100%)`;
            box.button.style.borderColor = "#FFFFFF";
            box.button.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 18px ${skin.activeGlowColor}`;

            box.cornerPill.style.display = "none";
            box.statusBadge.style.display = "none";
            box.emblem.style.display = "flex";
            box.title.style.display = "-webkit-box";
            box.subtitle.style.display = "inline";

            box.emblem.textContent = "开";
            box.emblem.style.backgroundColor = "#FFFFFF";
            box.emblem.style.color = skin.themePrimary;
            box.title.textContent = "开启中...";
            box.title.style.color = "#FFFFFF";
            box.subtitle.textContent = `盲盒 #${box.boxIndex + 1}`;
            box.subtitle.style.color = "#FFF7ED";
          }
        } else {
          box.button.style.opacity = busy
            ? "0.58"
            : state.kind === "revealed"
              ? "0.82"
              : "1";
          box.button.style.animation = "none";

          if (hasBoxImage) {
            box.button.className = "gl-btn gl-blind-box-art";
            box.button.dataset["hasArt"] = "true";
            box.button.style.background = "";
            box.button.style.backgroundColor = skin.themeBgTop;
            box.button.style.backgroundImage = artCssUrl;
            box.button.style.backgroundSize = "cover";
            box.button.style.backgroundPosition = "center";
            box.button.style.backgroundRepeat = "no-repeat";
            box.button.style.borderColor = "";
            box.button.style.boxShadow = "";
            box.button.style.setProperty(
              "--gl-box-border",
              withHexAlpha(skin.accentColor, "CC"),
            );
            box.button.style.setProperty(
              "--gl-box-shadow",
              "0 4px 10px rgba(0, 0, 0, 0.34), inset 0 0 0 1px rgba(255, 255, 255, 0.2)",
            );

            box.cornerPill.style.display = "inline-flex";
            box.statusBadge.style.display = "none";
            box.emblem.style.display = "none";
            box.title.style.display = "none";
            box.subtitle.style.display = "none";
          } else {
            box.button.className = "gl-btn";
            box.button.dataset["hasArt"] = "false";
            box.button.style.background = `linear-gradient(150deg, ${skin.themePrimary} 0%, ${skin.themeBgTop} 100%)`;
            box.button.style.borderColor = skin.accentColor;
            box.button.style.boxShadow = "0 3px 0 rgba(0, 0, 0, 0.28)";

            box.cornerPill.style.display = "none";
            box.statusBadge.style.display = "none";
            box.emblem.style.display = "flex";
            box.title.style.display = "-webkit-box";
            box.subtitle.style.display = "inline";

            box.emblem.textContent = "?";
            box.emblem.style.backgroundColor = skin.accentColor;
            box.emblem.style.color = accentInk.textColor;
            box.title.textContent = `盲盒 #${box.boxIndex + 1}`;
            box.title.style.color = "#FFFFFF";
            box.title.style.textShadow = "none";
            box.subtitle.textContent = "点击拆开";
            box.subtitle.style.color = skin.accentColor;
          }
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
