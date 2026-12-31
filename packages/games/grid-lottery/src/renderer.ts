import { bindSkinCssVars } from "@h5-games/dom-kit";
import type {
  EightGridSlots,
  GridLotteryState,
  GridVariant,
} from "./controller.js";
import { withHexAlpha, type GridSkinConfig } from "./manifest.js";
import { mountBlindBoxCells } from "./view-blind-box.js";
import { mountNineGridCells } from "./view-nine-grid.js";

const BOARD_KEYFRAMES_CSS = `
@keyframes gl-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.045); }
}
@keyframes gl-shake {
  0%, 100% { transform: rotate(0deg) scale(1.03); }
  25% { transform: rotate(-5deg) scale(1.05); }
  75% { transform: rotate(5deg) scale(1.05); }
}
@keyframes gl-flip-open {
  0% { transform: perspective(420px) rotateY(0deg) scale(1); }
  50% { transform: perspective(420px) rotateY(90deg) scale(1.06); }
  100% { transform: perspective(420px) rotateY(0deg) scale(1.04); }
}
@keyframes gl-reveal-pop {
  0% { transform: scale(0.88); }
  65% { transform: scale(1.06); }
  100% { transform: scale(1.02); }
}
@keyframes gl-reveal-flip {
  0% { transform: perspective(520px) rotateY(-88deg) scale(0.94); opacity: 0.72; }
  65% { transform: perspective(520px) rotateY(8deg) scale(1.05); opacity: 1; }
  100% { transform: perspective(520px) rotateY(0deg) scale(1.02); opacity: 1; }
}
.gl-btn { transition: transform 140ms ease, box-shadow 160ms ease, opacity 160ms ease, border-color 160ms ease; }
.gl-btn:active:not(:disabled) { transform: scale(0.95); }
.gl-blind-box-art {
  border-color: var(--gl-box-border, rgba(255, 209, 102, 0.8));
  box-shadow: var(--gl-box-shadow, 0 4px 10px rgba(0, 0, 0, 0.34));
}
.gl-blind-box-art:hover:not(:disabled) {
  transform: translateY(-2px) scale(1.035);
  border-color: var(--gl-glow, #ffd166);
  box-shadow: 0 0 0 2px var(--gl-glow, #ffd166), 0 0 18px var(--gl-glow, #ffd166), 0 6px 14px rgba(0, 0, 0, 0.38);
}
.gl-tile { transition: transform 110ms ease, box-shadow 110ms ease, background-color 110ms ease; }
`;

export interface GridBoardViewOptions {
  readonly container: HTMLElement;
  readonly variant: GridVariant;
  readonly slots: EightGridSlots;
  readonly initialSkin: GridSkinConfig;
  readonly initialState: GridLotteryState;
  readonly onCenterAction: () => void;
  readonly onBoxSelect: (boxIndex: number) => void;
}

export interface GridBoardView {
  applySkin(skin: GridSkinConfig): void;
  renderState(state: GridLotteryState): void;
  destroy(): void;
}

export function resolveGridStageBackground(skin: GridSkinConfig): string {
  return skin.bgImage.trim().length > 0
    ? "transparent"
    : `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
}

export function createGridBoardView(
  options: GridBoardViewOptions,
): GridBoardView {
  const doc = options.container.ownerDocument;
  let skin = options.initialSkin;
  let lastState = options.initialState;

  const stage = doc.createElement("div");
  stage.dataset["role"] = "grid-lottery-stage";
  stage.dataset["variant"] = options.variant;
  stage.style.width = "100%";
  stage.style.height = "100%";
  stage.style.display = "flex";
  stage.style.alignItems = "center";
  stage.style.justifyContent = "center";
  stage.style.padding = "10px";
  stage.style.boxSizing = "border-box";
  stage.style.borderRadius = "20px";
  stage.style.position = "relative";
  stage.style.overflow = "hidden";
  stage.style.userSelect = "none";
  stage.style.fontFamily =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

  const styleEl = doc.createElement("style");
  styleEl.textContent = BOARD_KEYFRAMES_CSS;
  stage.appendChild(styleEl);

  const cabinet = doc.createElement("div");
  cabinet.setAttribute("role", "region");
  cabinet.setAttribute(
    "aria-label",
    options.variant === "blind_box" ? "九宫格盲盒抽奖面板" : "九宫格跑马灯抽奖面板",
  );
  cabinet.style.width = "100%";
  cabinet.style.height = "100%";
  cabinet.style.maxWidth = "360px";
  cabinet.style.maxHeight = "360px";
  cabinet.style.aspectRatio = "1 / 1";
  cabinet.style.padding = "10px";
  cabinet.style.boxSizing = "border-box";
  cabinet.style.borderRadius = "18px";
  cabinet.style.border = `2px solid ${skin.accentColor}`;
  cabinet.style.background = "rgba(0, 0, 0, 0.24)";

  const grid = doc.createElement("div");
  grid.style.display = "grid";
  grid.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
  grid.style.gridTemplateRows = "repeat(3, minmax(0, 1fr))";
  grid.style.gap = "8px";
  grid.style.width = "100%";
  grid.style.height = "100%";

  const variantHandle =
    options.variant === "nine_grid"
      ? mountNineGridCells({
          doc,
          grid,
          slots: options.slots,
          onCenterAction: options.onCenterAction,
        })
      : mountBlindBoxCells({
          doc,
          grid,
          onBoxSelect: options.onBoxSelect,
        });

  cabinet.appendChild(grid);
  stage.appendChild(cabinet);
  options.container.textContent = "";
  options.container.appendChild(stage);

  const paintAll = (): void => {
    bindSkinCssVars(stage, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      cellBg: skin.cellBg,
      activeGlowColor: skin.activeGlowColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    const activeGlow =
      lastState.kind === "animating" || lastState.kind === "revealed";
    const hasBgArt = skin.bgImage.trim().length > 0;
    stage.style.background = resolveGridStageBackground(skin);
    cabinet.style.background = hasBgArt
      ? "rgba(15, 6, 24, 0.28)"
      : "rgba(0, 0, 0, 0.24)";
    cabinet.style.borderColor = hasBgArt
      ? withHexAlpha(skin.accentColor, "AA")
      : skin.accentColor;
    cabinet.style.boxShadow = activeGlow
      ? `inset 0 2px 12px rgba(0, 0, 0, 0.36), 0 0 24px ${withHexAlpha(skin.activeGlowColor, "55")}`
      : hasBgArt
        ? "inset 0 1px 10px rgba(0, 0, 0, 0.25)"
        : "inset 0 2px 12px rgba(0, 0, 0, 0.36), 0 8px 24px rgba(0, 0, 0, 0.28)";
    variantHandle.paint(skin, lastState);
  };

  paintAll();

  return {
    applySkin(nextSkin: GridSkinConfig): void {
      skin = nextSkin;
      paintAll();
    },
    renderState(nextState: GridLotteryState): void {
      lastState = nextState;
      paintAll();
    },
    destroy(): void {
      variantHandle.destroy();
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
