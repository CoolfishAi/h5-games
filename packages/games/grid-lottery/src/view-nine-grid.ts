import type { PrizeConfig } from "@h5-games/contract";
import {
  CENTER_CELL_INDEX,
  GRID_CELL_COUNT,
  type EightGridSlots,
  type GridLotteryState,
  type GridPrizeSlot,
} from "./controller.js";
import {
  compositeHexOver,
  resolveGridSurfaceInk,
  withHexAlpha,
  type GridSkinConfig,
} from "./manifest.js";

export interface VariantBoardHandle {
  paint(skin: GridSkinConfig, state: GridLotteryState): void;
  destroy(): void;
}

interface NineGridTileRef {
  readonly cellIndex: number;
  readonly root: HTMLDivElement;
  readonly label: HTMLSpanElement;
  readonly badge: HTMLSpanElement | null;
}

function createPrizeThumb(doc: Document, prize: PrizeConfig): HTMLDivElement {
  const wrap = doc.createElement("div");
  wrap.style.width = "32px";
  wrap.style.height = "32px";
  wrap.style.borderRadius = "8px";
  wrap.style.display = "flex";
  wrap.style.alignItems = "center";
  wrap.style.justifyContent = "center";
  wrap.style.overflow = "hidden";
  wrap.style.flexShrink = "0";
  wrap.style.background = "rgba(255, 255, 255, 0.72)";

  const img = doc.createElement("img");
  img.src = prize.imageUrl;
  img.alt = prize.name;
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.objectFit = "contain";
  img.style.pointerEvents = "none";
  img.addEventListener("error", () => {
    wrap.textContent = prize.kind === "none" ? "运" : "礼";
    wrap.style.fontSize = "14px";
    wrap.style.fontWeight = "800";
    wrap.style.color = "#9B1C1C";
  });

  wrap.appendChild(img);
  return wrap;
}

export function mountNineGridCells(options: {
  readonly doc: Document;
  readonly grid: HTMLDivElement;
  readonly slots: EightGridSlots;
  readonly onCenterAction: () => void;
}): VariantBoardHandle {
  const { doc, grid, slots, onCenterAction } = options;
  const slotByCell = new Map<number, GridPrizeSlot>();
  for (const slot of slots) {
    slotByCell.set(slot.cellIndex, slot);
  }

  const tiles: NineGridTileRef[] = [];
  let centerButton: HTMLButtonElement | null = null;
  let centerTitleEl: HTMLSpanElement | null = null;
  let centerSubEl: HTMLSpanElement | null = null;

  for (let cellIndex = 0; cellIndex < GRID_CELL_COUNT; cellIndex += 1) {
    if (cellIndex === CENTER_CELL_INDEX) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "gl-btn";
      btn.dataset["role"] = "center-cta";
      btn.dataset["cellIndex"] = String(cellIndex);
      btn.style.display = "flex";
      btn.style.flexDirection = "column";
      btn.style.alignItems = "center";
      btn.style.justifyContent = "center";
      btn.style.gap = "3px";
      btn.style.padding = "6px";
      btn.style.borderRadius = "14px";
      btn.style.border = "2px solid transparent";
      btn.style.color = "#FFFFFF";
      btn.style.cursor = "pointer";
      btn.style.touchAction = "manipulation";
      btn.style.textAlign = "center";

      const title = doc.createElement("span");
      title.style.fontSize = "15px";
      title.style.fontWeight = "800";
      title.style.lineHeight = "1.15";
      title.style.textShadow = "0 1px 2px rgba(0, 0, 0, 0.35)";

      const sub = doc.createElement("span");
      sub.style.fontSize = "10px";
      sub.style.fontWeight = "600";
      sub.style.opacity = "0.92";

      btn.appendChild(title);
      btn.appendChild(sub);
      btn.addEventListener("click", onCenterAction);
      grid.appendChild(btn);

      centerButton = btn;
      centerTitleEl = title;
      centerSubEl = sub;
      continue;
    }

    const slot = slotByCell.get(cellIndex);
    if (slot === undefined) {
      continue;
    }

    const tile = doc.createElement("div");
    tile.className = "gl-tile";
    tile.dataset["role"] = "prize-cell";
    tile.dataset["cellIndex"] = String(cellIndex);
    tile.dataset["ringIndex"] = String(slot.ringIndex);
    tile.dataset["prizeId"] = slot.prize.prizeId;
    tile.style.position = "relative";
    tile.style.display = "flex";
    tile.style.flexDirection = "column";
    tile.style.alignItems = "center";
    tile.style.justifyContent = "center";
    tile.style.gap = "4px";
    tile.style.padding = "6px 4px";
    tile.style.boxSizing = "border-box";
    tile.style.borderRadius = "12px";
    tile.style.border = "2px solid transparent";
    tile.style.overflow = "hidden";

    let badge: HTMLSpanElement | null = null;
    if (slot.prize.kind !== "none") {
      badge = doc.createElement("span");
      badge.textContent = "好礼";
      badge.style.position = "absolute";
      badge.style.top = "3px";
      badge.style.right = "3px";
      badge.style.fontSize = "9px";
      badge.style.fontWeight = "700";
      badge.style.padding = "1px 4px";
      badge.style.borderRadius = "999px";
      badge.style.color = "#FFFFFF";
      tile.appendChild(badge);
    }

    const label = doc.createElement("span");
    label.textContent = slot.prize.name;
    label.style.fontSize = "11px";
    label.style.fontWeight = "700";
    label.style.lineHeight = "1.2";
    label.style.textAlign = "center";
    label.style.maxWidth = "100%";
    label.style.overflow = "hidden";
    label.style.display = "-webkit-box";
    label.style.webkitLineClamp = "2";
    label.style.webkitBoxOrient = "vertical";

    tile.appendChild(createPrizeThumb(doc, slot.prize));
    tile.appendChild(label);
    grid.appendChild(tile);
    tiles.push({ cellIndex, root: tile, label, badge });
  }

  return {
    paint(skin: GridSkinConfig, state: GridLotteryState): void {
      const busy = state.kind === "requesting" || state.kind === "animating";
      if (centerButton && centerTitleEl && centerSubEl) {
        centerButton.disabled = busy;
        centerButton.style.cursor = busy ? "not-allowed" : "pointer";
        centerButton.style.opacity = busy ? "0.86" : "1";
        centerButton.style.background = `linear-gradient(180deg, ${skin.themePrimary} 0%, ${skin.themeBgTop} 100%)`;
        centerButton.style.borderColor = skin.accentColor;
        centerButton.style.boxShadow = busy
          ? "inset 0 2px 6px rgba(0, 0, 0, 0.35)"
          : `0 4px 0 rgba(0, 0, 0, 0.28), 0 0 14px ${withHexAlpha(skin.activeGlowColor, "66")}`;
        centerButton.style.animation =
          state.kind === "idle" ? "gl-pulse 2s ease-in-out infinite" : "none";
        centerTitleEl.textContent = skin.centerButtonText;
        centerSubEl.textContent = busy
          ? "好运降临中..."
          : state.kind === "revealed"
            ? "再抽一次"
            : "点击开奖";
      }

      const activeCellIndex =
        state.kind === "animating" || state.kind === "revealed"
          ? state.activeCellIndex
          : null;
      const cellInk = resolveGridSurfaceInk(skin.cellBg);
      const activeInk = resolveGridSurfaceInk(skin.activeGlowColor);
      const activeBadgeInk = resolveGridSurfaceInk(skin.themePrimary);
      const inactiveBadgeInk = resolveGridSurfaceInk(
        compositeHexOver(skin.themePrimary, 0xcc / 255, skin.cellBg),
      );

      for (const tile of tiles) {
        const isActive = activeCellIndex === tile.cellIndex;
        const isWinner = isActive && state.kind === "revealed";
        tile.root.dataset["active"] = isActive ? "true" : "false";
        tile.root.dataset["revealed"] = isWinner ? "true" : "false";
        tile.root.dataset["surfaceTone"] = (
          isActive ? activeInk.isDarkSurface : cellInk.isDarkSurface
        )
          ? "dark"
          : "light";
        if (tile.badge) {
          tile.badge.style.backgroundColor = isActive
            ? skin.themePrimary
            : withHexAlpha(skin.themePrimary, "CC");
          tile.badge.style.color = isActive
            ? activeBadgeInk.textColor
            : inactiveBadgeInk.textColor;
        }
        if (isActive) {
          tile.root.style.backgroundColor = skin.activeGlowColor;
          tile.root.style.borderColor = "#FFFFFF";
          tile.root.style.boxShadow = `0 0 0 3px ${skin.activeGlowColor}, 0 0 18px ${skin.activeGlowColor}`;
          tile.root.style.transform = "scale(1.04)";
          tile.root.style.zIndex = "2";
          tile.root.style.animation = isWinner
            ? "gl-pulse 0.9s ease-in-out infinite"
            : "none";
          tile.label.style.color = activeInk.textColor;
          tile.label.style.textShadow = activeInk.textShadow;
        } else {
          tile.root.style.backgroundColor = skin.cellBg;
          tile.root.style.borderColor = withHexAlpha(skin.accentColor, "99");
          tile.root.style.boxShadow = "0 3px 0 rgba(0, 0, 0, 0.22)";
          tile.root.style.transform = "scale(1)";
          tile.root.style.zIndex = "1";
          tile.root.style.animation = "none";
          tile.label.style.color = cellInk.textColor;
          tile.label.style.textShadow = cellInk.textShadow;
        }
      }
    },
    destroy(): void {
      centerButton?.removeEventListener("click", onCenterAction);
    },
  };
}
