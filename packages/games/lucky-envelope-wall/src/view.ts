import { bindSkinCssVars } from "@h5-games/dom-kit";
import type { LuckyEnvelopeWallPhaseState } from "./controller.js";
import type { LuckyEnvelopeWallSkinConfig } from "./manifest.js";

export interface LuckyEnvelopeWallViewHandle {
  readonly root: HTMLDivElement;
  sync(state: LuckyEnvelopeWallPhaseState, skin: LuckyEnvelopeWallSkinConfig): void;
  destroy(): void;
}

interface EnvelopeCell {
  readonly btn: HTMLButtonElement;
  readonly seal: HTMLSpanElement;
}

export function createLuckyEnvelopeWallView(container: HTMLElement, onTrigger: (index?: number) => void): LuckyEnvelopeWallViewHandle {
  const doc = container.ownerDocument;
  const cleanups: Array<() => void> = [];
  const root = doc.createElement("div");
  root.style.cssText = "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";
  const grid = doc.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:10px;width:100%;max-width:336px;padding:12px;border-radius:20px;background:rgba(69,10,10,0.58);border:2px solid rgba(250,204,21,0.75);";
  const cells: EnvelopeCell[] = [];
  for (let i = 0; i < 12; i += 1) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", `拆开${i + 1}号红包`);
    btn.style.cssText = "position:relative;height:78px;border-radius:12px;border:1.5px solid #facc15;background:linear-gradient(160deg,#dc2626,#991b1b);color:#fef08a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;transition:transform 0.28s ease,opacity 0.28s ease;";
    const seal = doc.createElement("span");
    seal.textContent = "福";
    seal.style.cssText = "width:28px;height:28px;border-radius:999px;background:#facc15;color:#7f1d1d;font-weight:900;font-size:14px;display:inline-flex;align-items:center;justify-content:center;";
    const num = doc.createElement("span");
    num.textContent = `${i + 1}号`;
    num.style.cssText = "font-size:10px;font-weight:700;color:#fef3c7;";
    btn.appendChild(seal);
    btn.appendChild(num);
    const cellIndex = i;
    const handleClick = (): void => onTrigger(cellIndex);
    btn.addEventListener("click", handleClick);
    cleanups.push(() => btn.removeEventListener("click", handleClick));
    cells.push({ btn, seal });
    grid.appendChild(btn);
  }
  root.appendChild(grid);
  const sync = (state: LuckyEnvelopeWallPhaseState, skin: LuckyEnvelopeWallSkinConfig): void => {
    bindSkinCssVars(root, { ...skin });
    const active = state.kind === "animating" || state.kind === "revealed";
    grid.style.borderColor = skin.accentColor;
    for (let i = 0; i < cells.length; i += 1) {
      const { btn, seal } = cells[i]!;
      btn.style.borderColor = skin.accentColor;
      btn.style.background = `linear-gradient(160deg,${skin.themePrimary},${skin.themeBgTop})`;
      seal.style.background = skin.sealColor;
      if (active && i === state.selectedIndex) {
        btn.style.transform = "scale(1.1) translateY(-4px)";
        btn.style.boxShadow = `0 10px 24px ${skin.accentColor}88`;
        seal.textContent = state.kind === "revealed" && state.outcome.kind === "win" ? "奖" : "开";
      } else {
        btn.style.transform = "scale(1)";
        btn.style.boxShadow = "none";
        seal.textContent = "福";
      }
    }
  };
  container.textContent = "";
  container.appendChild(root);
  return {
    root,
    sync,
    destroy(): void {
      for (const cleanup of cleanups) {
        cleanup();
      }
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
