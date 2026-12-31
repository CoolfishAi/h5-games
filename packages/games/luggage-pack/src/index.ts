import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  GRID_SIZE,
  LuggagePackController,
  type RuntimeLuggageItem,
} from "./controller.js";
import {
  luggagePackManifest,
  resolveLuggagePackSkin,
  type LuggagePackSkinConfig,
} from "./manifest.js";

function renderShapePreview(doc: Document, item: RuntimeLuggageItem, ctrl: LuggagePackController): HTMLElement {
  const cells = ctrl.getRotatedCells(item);
  let maxR = 0;
  let maxC = 0;
  for (const [r, c] of cells) {
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  const cols = maxC + 1;
  const rows = maxR + 1;
  const occupied = new Set(cells.map(([r, c]) => `${r},${c}`));

  const gridEl = doc.createElement("div");
  gridEl.style.cssText = `display:grid;grid-template-columns:repeat(${cols},8px);grid-template-rows:repeat(${rows},8px);gap:2px;`;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const dot = doc.createElement("span");
      dot.style.cssText = `display:block;width:8px;height:8px;border-radius:2px;background:${occupied.has(`${r},${c}`) ? item.spec.color : "transparent"};`;
      gridEl.appendChild(dot);
    }
  }
  return gridEl;
}

export const luggagePackModule: GameModule = {
  manifest: luggagePackManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: LuggagePackSkinConfig = resolveLuggagePackSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:8px 12px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top suitcase trip header
    const headerCard = doc.createElement("div");
    headerCard.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:14px;background:rgba(7,22,42,0.82);border:1.5px solid rgba(250,204,21,0.45);color:#F0F9FF;";

    const headerLeft = doc.createElement("div");
    headerLeft.style.cssText = "display:flex;align-items:center;gap:8px;";

    const suitcaseThumb = doc.createElement("img");
    suitcaseThumb.alt = "";
    suitcaseThumb.draggable = false;
    suitcaseThumb.style.cssText =
      "width:34px;height:34px;object-fit:contain;border-radius:8px;flex-shrink:0;";
    suitcaseThumb.addEventListener("error", () => {
      suitcaseThumb.style.display = "none";
    });
    suitcaseThumb.addEventListener("load", () => {
      if (skin.suitcaseImage) suitcaseThumb.style.display = "block";
    });

    const tripMeta = doc.createElement("div");
    tripMeta.style.cssText = "display:flex;flex-direction:column;gap:1px;";
    const tripTitle = doc.createElement("strong");
    tripTitle.style.cssText = "font-size:14px;font-weight:900;";
    const packedCountEl = doc.createElement("span");
    packedCountEl.style.cssText = "font-size:11px;color:rgba(224,242,254,0.84);";
    tripMeta.append(tripTitle, packedCountEl);
    headerLeft.append(suitcaseThumb, tripMeta);

    const fillBadge = doc.createElement("span");
    fillBadge.style.cssText =
      "padding:4px 9px;border-radius:999px;font-size:12px;font-weight:900;white-space:nowrap;";
    headerCard.append(headerLeft, fillBadge);

    // Center 4x4 suitcase grid inside hardshell frame
    const suitcaseWrap = doc.createElement("div");
    suitcaseWrap.style.cssText =
      "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;";

    const handleBar = doc.createElement("div");
    handleBar.style.cssText =
      "width:72px;height:10px;border-radius:8px 8px 0 0;border:2.5px solid #FACC15;border-bottom:none;";

    const suitcaseShell = doc.createElement("div");
    suitcaseShell.setAttribute("data-role", "suitcase-shell");
    suitcaseShell.style.cssText =
      "padding:8px;border-radius:18px;box-shadow:0 12px 28px rgba(0,0,0,0.42);transition:border-color 0.2s;";

    const gridBoard = doc.createElement("div");
    gridBoard.style.cssText =
      "display:grid;grid-template-columns:repeat(4,48px);grid-template-rows:repeat(4,48px);gap:5px;";

    const cellButtons: HTMLButtonElement[][] = [];
    for (let r = 0; r < GRID_SIZE; r += 1) {
      const rowBtns: HTMLButtonElement[] = [];
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cellBtn = doc.createElement("button");
        cellBtn.type = "button";
        cellBtn.setAttribute("data-cell", `${r}-${c}`);
        cellBtn.style.cssText =
          "width:48px;height:48px;border-radius:10px;border:1.5px dashed rgba(255,255,255,0.28);background:rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:center;font-size:21px;cursor:pointer;padding:0;transition:transform 0.1s,background 0.12s;";
        cellBtn.addEventListener("click", () => {
          if (!destroyed) ctrl.tapCell(r, c);
        });
        rowBtns.push(cellBtn);
        gridBoard.appendChild(cellBtn);
      }
      cellButtons.push(rowBtns);
    }

    suitcaseShell.appendChild(gridBoard);
    suitcaseWrap.append(handleBar, suitcaseShell);

    // Status message bar
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:11px;font-weight:800;padding:5px 8px;border-radius:10px;background:rgba(7,22,42,0.78);border:1px solid rgba(255,255,255,0.16);color:#E0F2FE;";

    // Bottom tray + Rotate / Clear controls
    const trayWrap = doc.createElement("div");
    trayWrap.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:8px 10px;border-radius:16px;background:rgba(7,22,42,0.84);border:1.5px solid rgba(250,204,21,0.36);";

    const itemRow = doc.createElement("div");
    itemRow.style.cssText =
      "display:flex;align-items:stretch;justify-content:center;gap:6px;flex-wrap:nowrap;";

    const actionRow = doc.createElement("div");
    actionRow.style.cssText = "display:flex;gap:8px;";

    const rotateBtn = doc.createElement("button");
    rotateBtn.type = "button";
    rotateBtn.setAttribute("data-action", "rotate");
    rotateBtn.textContent = "旋转90° (R)";
    rotateBtn.style.cssText =
      "flex:1.3;height:38px;border:none;border-radius:999px;font-size:13px;font-weight:900;cursor:pointer;";

    const clearBtn = doc.createElement("button");
    clearBtn.type = "button";
    clearBtn.setAttribute("data-action", "clear");
    clearBtn.textContent = "清空重摆";
    clearBtn.style.cssText =
      "flex:1;height:38px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.32);background:rgba(255,255,255,0.1);color:#F0F9FF;font-size:13px;font-weight:800;cursor:pointer;";

    actionRow.append(rotateBtn, clearBtn);
    trayWrap.append(itemRow, actionRow);
    root.append(headerCard, suitcaseWrap, statusBar, trayWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      headerCard.style.borderColor = skin.accentColor;
      trayWrap.style.borderColor = skin.accentColor;
      handleBar.style.borderColor = skin.accentColor;
      suitcaseShell.style.border = `3px solid ${skin.accentColor}`;
      suitcaseShell.style.background = `linear-gradient(160deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
      fillBadge.style.background = skin.accentColor;
      fillBadge.style.color = skin.themeBgBottom;
      rotateBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      rotateBtn.style.color = skin.themeBgBottom;
      clearBtn.style.borderColor = skin.themePrimary;

      if (skin.suitcaseImage) {
        suitcaseThumb.src = skin.suitcaseImage;
        suitcaseThumb.style.display = "block";
      } else {
        suitcaseThumb.removeAttribute("src");
        suitcaseThumb.style.display = "none";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      tripTitle.textContent = ctrl.currentPuzzle.destination;
      packedCountEl.textContent = `已封箱 ${ctrl.suitcasesPacked} 只 · 满格 +45`;
      fillBadge.textContent = `${ctrl.filledCellCount}/16 格`;

      const itemById = new Map(ctrl.items.map((it) => [it.spec.id, it]));
      for (let r = 0; r < GRID_SIZE; r += 1) {
        for (let c = 0; c < GRID_SIZE; c += 1) {
          const btn = cellButtons[r]?.[c];
          if (!btn) continue;
          const id = ctrl.grid[r]?.[c] ?? null;
          const occupant = id ? itemById.get(id) : undefined;
          if (occupant) {
            btn.textContent = occupant.spec.icon;
            btn.style.background = occupant.spec.color;
            btn.style.border = "2px solid #FFFFFF";
            btn.style.boxShadow = "inset 0 2px 6px rgba(255,255,255,0.35)";
          } else {
            btn.textContent = "";
            btn.style.background = "rgba(255,255,255,0.09)";
            btn.style.border = `1.5px dashed ${skin.accentColor}66`;
            btn.style.boxShadow = "none";
          }
          btn.disabled = ctrl.phase !== "playing";
        }
      }

      // Render tray item buttons
      itemRow.textContent = "";
      for (const item of ctrl.items) {
        const isSelected = ctrl.selectedItemId === item.spec.id && !item.placed;
        const card = doc.createElement("button");
        card.type = "button";
        card.setAttribute("data-item-id", item.spec.id);
        card.disabled = ctrl.phase !== "playing";
        card.style.cssText = `flex:1;min-width:0;padding:5px 3px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:3px;cursor:pointer;border:2px solid ${
          isSelected ? skin.accentColor : item.placed ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.25)"
        };background:${
          isSelected ? "rgba(250,204,21,0.22)" : item.placed ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.1)"
        };opacity:${item.placed ? "0.45" : "1"};color:#F0F9FF;`;

        const topLabel = doc.createElement("span");
        topLabel.style.cssText = "font-size:15px;line-height:1;";
        topLabel.textContent = item.spec.icon;

        const preview = renderShapePreview(doc, item, ctrl);

        const caption = doc.createElement("span");
        caption.style.cssText = "font-size:10px;font-weight:800;white-space:nowrap;";
        caption.textContent = item.placed ? "已装入" : item.spec.label;

        card.append(topLabel, preview, caption);
        card.addEventListener("click", () => {
          if (!destroyed) ctrl.selectItem(item.spec.id);
        });
        itemRow.appendChild(card);
      }

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.16)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#E0F2FE";

      const playing = ctrl.phase === "playing";
      const hasActiveUnplaced = Boolean(
        ctrl.selectedItemId && !ctrl.getItemById(ctrl.selectedItemId)?.placed,
      );
      rotateBtn.disabled = !playing || !hasActiveUnplaced;
      rotateBtn.style.opacity = playing && hasActiveUnplaced ? "1" : "0.52";
      clearBtn.disabled = !playing || ctrl.filledCellCount === 0;
      clearBtn.style.opacity = playing && ctrl.filledCellCount > 0 ? "1" : "0.52";
    };

    const ctrl = new LuggagePackController(
      context.snapshot.rules.gameDurationSec ?? 40,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onRotateClick = (): void => {
      if (!destroyed) ctrl.rotateSelected();
    };
    const onClearClick = (): void => {
      if (!destroyed) ctrl.clearBoard();
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const target = e.target;
      const tag =
        target !== null && typeof target === "object" && "tagName" in target
          ? String(target.tagName).toUpperCase()
          : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "KeyR") {
        e.preventDefault();
        ctrl.rotateSelected();
      }
    };

    rotateBtn.addEventListener("click", onRotateClick);
    clearBtn.addEventListener("click", onClearClick);
    win?.addEventListener("keydown", onKeyDown);

    context.container.textContent = "";
    context.container.appendChild(root);
    applySkinToDom();
    syncView();

    return {
      start(): void {
        if (!destroyed) ctrl.start();
      },
      pause(): void {
        ctrl.pause();
      },
      resume(): void {
        if (!destroyed) ctrl.resume();
      },
      reset(): void {
        if (!destroyed) ctrl.reset();
      },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveLuggagePackSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        rotateBtn.removeEventListener("click", onRotateClick);
        clearBtn.removeEventListener("click", onClearClick);
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_LUGGAGE_PACK_SKIN,
  luggagePackEngineParamsSchema,
  engineParamsSchema,
  luggagePackManifest,
  resolveLuggagePackSkin,
  type LuggagePackEngineParams,
  type LuggagePackSkinConfig,
} from "./manifest.js";
export {
  GRID_SIZE,
  ITEM_PLACE_POINTS,
  LUGGAGE_PUZZLES,
  LuggagePackController,
  SUITCASE_COMPLETE_BONUS,
  rotateCellsCW,
  type CellCoord,
  type LuggagePuzzle,
  type RuntimeLuggageItem,
  type TravelItemSolution,
  type TravelItemSpec,
} from "./controller.js";
