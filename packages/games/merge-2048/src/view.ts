import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { Merge2048State, SlideDirection } from "./controller.js";
import type { Merge2048SkinConfig } from "./manifest.js";

const TILE_PALETTE: Readonly<Record<number, { readonly bg: string; readonly fg: string }>> = {
  0: { bg: "rgba(148, 163, 184, 0.24)", fg: "transparent" },
  2: { bg: "linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)", fg: "#78350f" },
  4: { bg: "linear-gradient(180deg, #fde68a 0%, #fcd34d 100%)", fg: "#78350f" },
  8: { bg: "linear-gradient(180deg, #fdba74 0%, #fb923c 100%)", fg: "#ffffff" },
  16: { bg: "linear-gradient(180deg, #fb923c 0%, #f97316 100%)", fg: "#ffffff" },
  32: { bg: "linear-gradient(180deg, #f87171 0%, #ef4444 100%)", fg: "#ffffff" },
  64: { bg: "linear-gradient(180deg, #fb7185 0%, #e11d48 100%)", fg: "#ffffff" },
  128: { bg: "linear-gradient(180deg, #38bdf8 0%, #0284c7 100%)", fg: "#ffffff" },
  256: { bg: "linear-gradient(180deg, #818cf8 0%, #4f46e5 100%)", fg: "#fef08a" },
  512: { bg: "linear-gradient(180deg, #c084fc 0%, #7c3aed 100%)", fg: "#fef08a" },
  1024: { bg: "linear-gradient(180deg, #f59e0b 0%, #b45309 100%)", fg: "#fffbeb" },
  2048: { bg: "linear-gradient(180deg, #fde047 0%, #ea580c 100%)", fg: "#451a03" },
};

const MERGE_2048_CSS = `
.m2-stage {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 8px 14px 14px;
  box-sizing: border-box;
  user-select: none;
  touch-action: none;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.m2-meta-bar {
  width: 100%;
  max-width: 332px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.m2-chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(254, 240, 138, 0.52);
  color: #fef9c3;
  font-size: 12px;
  font-weight: 800;
}
.m2-chip-milestone {
  background: linear-gradient(135deg, var(--m2-accent, #fde047) 0%, var(--m2-tile-accent, #f59e0b) 100%);
  color: #451a03;
  border-color: #ffffff;
}
.m2-board {
  width: 100%;
  max-width: 332px;
  aspect-ratio: 1 / 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: repeat(4, 1fr);
  gap: 8px;
  padding: 10px;
  border-radius: 22px;
  background: var(--m2-board, #fef3c7);
  border: 3px solid var(--m2-primary, rgba(255, 255, 255, 0.85));
  box-shadow: 0 14px 28px rgba(15, 23, 42, 0.28);
  box-sizing: border-box;
}
.m2-tile {
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.14);
  transition: transform 0.08s ease;
}
.m2-tile-lg {
  font-size: 21px;
}
.m2-tile-xl {
  font-size: 17px;
}
.m2-dpad {
  display: grid;
  grid-template-columns: repeat(4, 62px);
  gap: 8px;
}
.m2-dir-btn {
  height: 36px;
  border-radius: 12px;
  border: 1.5px solid rgba(255, 255, 255, 0.72);
  background: rgba(15, 23, 42, 0.82);
  color: #fef08a;
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
}
.m2-dir-btn:active {
  transform: scale(0.94);
}
`;

export interface Merge2048View {
  applySkin(skin: Merge2048SkinConfig): void;
  renderState(state: Merge2048State): void;
  destroy(): void;
}

function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  if ("isContentEditable" in target && target.isContentEditable === true) {
    return true;
  }
  const tag =
    "tagName" in target && typeof target.tagName === "string"
      ? target.tagName.toUpperCase()
      : "";
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function createMerge2048View(options: {
  readonly container: HTMLElement;
  readonly initialSkin: Merge2048SkinConfig;
  readonly initialState: Merge2048State;
  readonly isActive?: () => boolean;
  readonly onMove: (direction: SlideDirection) => void;
}): Merge2048View {
  const doc = options.container.ownerDocument;
  const win = doc.defaultView;
  let skin = options.initialSkin;
  let state = options.initialState;
  let startX: number | null = null;
  let startY: number | null = null;

  const stage = doc.createElement("div");
  stage.className = "m2-stage";
  stage.dataset["role"] = "merge-2048-stage";

  const styleEl = doc.createElement("style");
  styleEl.textContent = MERGE_2048_CSS;
  stage.appendChild(styleEl);

  const metaBar = doc.createElement("div");
  metaBar.className = "m2-meta-bar";
  const maxChip = doc.createElement("span");
  maxChip.className = "m2-chip";
  const targetChip = doc.createElement("span");
  targetChip.className = "m2-chip";
  metaBar.append(maxChip, targetChip);

  const board = doc.createElement("div");
  board.className = "m2-board";
  board.dataset["role"] = "merge-2048-board";

  const tiles: HTMLDivElement[] = [];
  for (let i = 0; i < 16; i += 1) {
    const cell = doc.createElement("div");
    cell.className = "m2-tile";
    board.appendChild(cell);
    tiles.push(cell);
  }

  const dpad = doc.createElement("div");
  dpad.className = "m2-dpad";
  const dirButtons: Array<{ btn: HTMLButtonElement; handler: () => void }> = [];
  const dirs: readonly { readonly dir: SlideDirection; readonly label: string }[] = [
    { dir: "left", label: "← 左" },
    { dir: "up", label: "↑ 上" },
    { dir: "down", label: "↓ 下" },
    { dir: "right", label: "→ 右" },
  ];
  for (const item of dirs) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "m2-dir-btn";
    btn.textContent = item.label;
    const handler = (): void => options.onMove(item.dir);
    btn.addEventListener("click", handler);
    dirButtons.push({ btn, handler });
    dpad.appendChild(btn);
  }

  const onPointerDown = (event: PointerEvent): void => {
    startX = event.clientX;
    startY = event.clientY;
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (startX === null || startY === null) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    startX = null;
    startY = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      options.onMove(dx > 0 ? "right" : "left");
    } else {
      options.onMove(dy > 0 ? "down" : "up");
    }
  };
  const onPointerCancel = (): void => {
    startX = null;
    startY = null;
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const active = options.isActive
      ? options.isActive()
      : state.kind === "running";
    if (!active || isEditableTarget(event.target)) {
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      options.onMove("left");
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      options.onMove("right");
    } else if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      options.onMove("up");
    } else if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      options.onMove("down");
    }
  };

  board.addEventListener("pointerdown", onPointerDown);
  board.addEventListener("pointerup", onPointerUp);
  board.addEventListener("pointercancel", onPointerCancel);
  win?.addEventListener("pointerup", onPointerUp);
  win?.addEventListener("pointercancel", onPointerCancel);
  win?.addEventListener("keydown", onKeyDown);

  stage.append(metaBar, board, dpad);
  options.container.textContent = "";
  options.container.appendChild(stage);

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
    stage.style.setProperty("--m2-board", skin.boardBg);
    stage.style.setProperty("--m2-primary", skin.themePrimary);
    stage.style.setProperty("--m2-accent", skin.accentColor);
    stage.style.setProperty("--m2-tile-accent", skin.tileAccent);

    maxChip.textContent = `最大方块 ${state.maxTile}`;
    targetChip.className = state.milestoneReached
      ? "m2-chip m2-chip-milestone"
      : "m2-chip";
    targetChip.textContent = state.milestoneReached
      ? `达成 ${state.targetTile} · +100!`
      : `里程碑 ${state.targetTile} (+100分)`;

    for (let i = 0; i < 16; i += 1) {
      const val = state.grid[i] ?? 0;
      const cell = tiles[i]!;
      const pal = TILE_PALETTE[val] ?? TILE_PALETTE[2048]!;
      cell.style.background = pal.bg;
      cell.style.color = pal.fg;
      cell.className =
        val >= 1024
          ? "m2-tile m2-tile-xl"
          : val >= 128
            ? "m2-tile m2-tile-lg"
            : "m2-tile";
      cell.textContent = val > 0 ? String(val) : "";
    }
  };

  paint();

  return {
    applySkin(nextSkin: Merge2048SkinConfig): void {
      skin = nextSkin;
      paint();
    },
    renderState(nextState: Merge2048State): void {
      state = nextState;
      paint();
    },
    destroy(): void {
      board.removeEventListener("pointerdown", onPointerDown);
      board.removeEventListener("pointerup", onPointerUp);
      board.removeEventListener("pointercancel", onPointerCancel);
      win?.removeEventListener("pointerup", onPointerUp);
      win?.removeEventListener("pointercancel", onPointerCancel);
      win?.removeEventListener("keydown", onKeyDown);
      for (const item of dirButtons) {
        item.btn.removeEventListener("click", item.handler);
      }
      if (stage.parentElement === options.container) {
        options.container.removeChild(stage);
      }
    },
  };
}
