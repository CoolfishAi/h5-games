import type { DrawOutcome, PrizeConfig } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import { CHEST_COUNT, type TreasureChestState } from "./controller.js";
import type { TreasureChestSkinConfig } from "./manifest.js";

const STYLE_ID = "h5g-treasure-chest-style";

const TREASURE_CHEST_CSS = `
.h5g-tc-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 312px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 14px 8px 10px;
  box-sizing: border-box;
  border-radius: 22px;
  overflow: hidden;
  user-select: none;
  background: linear-gradient(180deg, var(--tc-bg-top), var(--tc-bg-bottom));
}
.h5g-tc-root.h5g-tc-transparent {
  background: transparent;
}
.h5g-tc-row {
  position: relative;
  width: 100%;
  max-width: 344px;
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  align-items: center;
}
.h5g-tc-chest {
  position: relative;
  height: 168px;
  border-radius: 18px;
  border: 1.5px solid rgba(254, 240, 138, 0.35);
  background: linear-gradient(180deg, rgba(12, 74, 110, 0.56) 0%, rgba(8, 47, 73, 0.88) 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding: 8px 4px 10px;
  gap: 6px;
  cursor: pointer;
  overflow: visible;
  transition: transform 0.18s ease, box-shadow 0.22s ease, opacity 0.2s ease, border-color 0.2s ease;
}
.h5g-tc-chest[data-jewel="ruby"] {
  --tc-jewel: #f43f5e;
  --tc-jewel-soft: rgba(244, 63, 94, 0.36);
}
.h5g-tc-chest[data-jewel="emerald"] {
  --tc-jewel: #10b981;
  --tc-jewel-soft: rgba(16, 185, 129, 0.36);
}
.h5g-tc-chest[data-jewel="sapphire"] {
  --tc-jewel: #38bdf8;
  --tc-jewel-soft: rgba(56, 189, 248, 0.38);
}
.h5g-tc-chest:hover {
  transform: translateY(-4px);
  border-color: var(--tc-jewel);
  box-shadow: 0 0 20px var(--tc-jewel-soft);
}
.h5g-tc-chest.h5g-tc-dim {
  opacity: 0.55;
}
.h5g-tc-beam {
  position: absolute;
  left: 50%;
  bottom: 46px;
  width: 72px;
  height: 180px;
  transform: translateX(-50%) scaleY(0);
  transform-origin: bottom center;
  background: linear-gradient(180deg, rgba(254, 240, 138, 0) 0%, rgba(254, 240, 138, 0.62) 60%, rgba(250, 204, 21, 0.9) 100%);
  border-radius: 999px;
  opacity: 0;
  pointer-events: none;
  z-index: 1;
  transition: transform 0.4s ease, opacity 0.35s ease;
}
.h5g-tc-glow {
  position: absolute;
  bottom: 34px;
  width: 76px;
  height: 22px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--tc-jewel-soft) 0%, transparent 72%);
  pointer-events: none;
}
.h5g-tc-visual {
  position: relative;
  z-index: 2;
  width: 84px;
  height: 84px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.h5g-tc-img {
  width: 84px;
  height: 84px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.h5g-tc-img-open {
  display: none;
}
.h5g-tc-chest.h5g-tc-opened .h5g-tc-img-closed {
  display: none;
}
.h5g-tc-chest.h5g-tc-opened .h5g-tc-img-open {
  display: block;
}
.h5g-tc-fallback-box {
  display: none;
  width: 68px;
  height: 52px;
  border-radius: 10px 10px 6px 6px;
  background: linear-gradient(180deg, #b45309 0%, #78350f 100%);
  border: 2.5px solid var(--tc-accent);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45), inset 0 8px 0 rgba(254, 240, 138, 0.25);
  position: relative;
}
.h5g-tc-fallback-box::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 14px;
  height: 16px;
  border-radius: 4px;
  background: var(--tc-jewel);
  border: 2px solid #fef08a;
}
.h5g-tc-chest.h5g-tc-fallback .h5g-tc-img {
  display: none;
}
.h5g-tc-chest.h5g-tc-fallback .h5g-tc-fallback-box {
  display: block;
}
.h5g-tc-chest.h5g-tc-opened.h5g-tc-fallback .h5g-tc-fallback-box {
  box-shadow: 0 0 24px #facc15, inset 0 12px 16px #fef08a;
}
.h5g-tc-label {
  position: relative;
  z-index: 2;
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(8, 47, 73, 0.85);
  border: 1px solid var(--tc-jewel);
  color: #f0f9ff;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}
.h5g-tc-popup {
  position: absolute;
  left: 4px;
  right: 4px;
  top: 8px;
  z-index: 5;
  padding: 6px 4px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
  border: 2px solid var(--tc-accent);
  color: #0c4a6e;
  text-align: center;
  opacity: 0;
  transform: translateY(16px) scale(0.86);
  transition: transform 0.35s cubic-bezier(0.22, 0.9, 0.32, 1.15), opacity 0.25s ease;
  pointer-events: none;
  box-shadow: 0 6px 18px rgba(8, 47, 73, 0.45);
}
.h5g-tc-popup-tag {
  display: block;
  font-size: 10px;
  font-weight: 800;
  color: #b45309;
}
.h5g-tc-popup-name {
  display: block;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.2;
}
.h5g-tc-chest.h5g-tc-shaking {
  animation: h5g-tc-shake var(--tc-duration, 1250ms) ease-in-out both;
  border-color: #fef08a;
  box-shadow: 0 0 24px rgba(250, 204, 21, 0.5);
  z-index: 4;
}
.h5g-tc-chest.h5g-tc-opened {
  border-color: #fef08a;
  box-shadow: 0 0 26px rgba(250, 204, 21, 0.58);
  transform: translateY(-4px) scale(1.03);
  z-index: 4;
}
.h5g-tc-chest.h5g-tc-opened .h5g-tc-beam {
  opacity: 1;
  transform: translateX(-50%) scaleY(1);
}
.h5g-tc-chest.h5g-tc-opened .h5g-tc-popup {
  opacity: 1;
  transform: translateY(-6px) scale(1);
}
@keyframes h5g-tc-shake {
  0% { transform: rotate(0deg) scale(1); }
  20% { transform: rotate(-4deg) scale(1.03); }
  38% { transform: rotate(4deg) scale(1.05); }
  56% { transform: rotate(-4deg) scale(1.05); }
  72% { transform: rotate(3deg) scale(1.04); }
  100% { transform: rotate(0deg) scale(1.03); }
}
.h5g-tc-key-dock {
  position: relative;
  width: 100%;
  height: 70px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.h5g-tc-key {
  width: 56px;
  height: 56px;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.45s cubic-bezier(0.22, 0.85, 0.32, 1), opacity 0.3s ease;
  z-index: 6;
}
.h5g-tc-key-img {
  width: 54px;
  height: 54px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}
.h5g-tc-key-fallback {
  display: none;
  font-size: 32px;
  line-height: 1;
}
.h5g-tc-key.h5g-tc-key-fb .h5g-tc-key-img {
  display: none;
}
.h5g-tc-key.h5g-tc-key-fb .h5g-tc-key-fallback {
  display: inline;
}
.h5g-tc-key.h5g-tc-key-glide {
  transform: translate(var(--tc-kx, 0px), -122px) rotate(-28deg) scale(0.92);
}
.h5g-tc-tip {
  font-size: 11px;
  font-weight: 700;
  color: #bae6fd;
  background: rgba(8, 47, 73, 0.84);
  border: 1px solid rgba(56, 189, 248, 0.4);
  padding: 2px 12px;
  border-radius: 999px;
}
`;

const JEWEL_META = [
  { id: "ruby", label: "红宝石箱" },
  { id: "emerald", label: "翡翠秘箱" },
  { id: "sapphire", label: "蓝宝石箱" },
] as const;

function ensureStyle(doc: Document): void {
  if (typeof doc.getElementById !== "function" || !doc.head) return;
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = TREASURE_CHEST_CSS;
  doc.head.appendChild(style);
}

function formatOutcome(outcome: DrawOutcome): {
  readonly tag: string;
  readonly name: string;
} {
  if (outcome.kind === "win") {
    const clean = outcome.record.prizeName
      .replace(/^[一二三四五六七八九十]+等奖\s*/, "")
      .trim();
    return {
      tag: "宝藏开启",
      name: clean.length > 8 ? `${clean.slice(0, 8)}…` : clean,
    };
  }
  return {
    tag: "深海祝福",
    name: outcome.message.length > 9 ? "下次必中" : outcome.message,
  };
}

export interface TreasureChestViewOptions {
  readonly container: HTMLElement;
  readonly prizes: readonly PrizeConfig[];
  readonly openDurationMs: number;
  readonly initialSkin: TreasureChestSkinConfig;
  readonly initialState: TreasureChestState;
  readonly onOpen: (chestIndex?: number) => void;
}

export interface TreasureChestView {
  applySkin(skin: TreasureChestSkinConfig): void;
  renderState(state: TreasureChestState): void;
  destroy(): void;
}

export function createTreasureChestView(
  options: TreasureChestViewOptions,
): TreasureChestView {
  const { container, openDurationMs, onOpen } = options;
  const doc = container.ownerDocument;
  ensureStyle(doc);

  const cleanups: Array<() => void> = [];
  const root = doc.createElement("div");
  root.className = "h5g-tc-root";
  root.style.setProperty("--tc-duration", `${openDurationMs}ms`);

  const row = doc.createElement("div");
  row.className = "h5g-tc-row";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "深海秘境三座宝箱");

  interface ChestRefs {
    readonly button: HTMLButtonElement;
    readonly closedImg: HTMLImageElement;
    readonly openImg: HTMLImageElement;
    readonly popupTag: HTMLSpanElement;
    readonly popupName: HTMLSpanElement;
  }

  const chests: ChestRefs[] = [];

  for (let i = 0; i < CHEST_COUNT; i += 1) {
    const jewel = JEWEL_META[i] ?? JEWEL_META[0];
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "h5g-tc-chest";
    btn.setAttribute("data-jewel", jewel.id);
    btn.setAttribute("aria-label", `开启${jewel.label}`);

    const beam = doc.createElement("span");
    beam.className = "h5g-tc-beam";
    beam.setAttribute("aria-hidden", "true");

    const glow = doc.createElement("span");
    glow.className = "h5g-tc-glow";
    glow.setAttribute("aria-hidden", "true");

    const visual = doc.createElement("span");
    visual.className = "h5g-tc-visual";

    const closedImg = doc.createElement("img");
    closedImg.className = "h5g-tc-img h5g-tc-img-closed";
    closedImg.alt = "";
    closedImg.draggable = false;

    const openImg = doc.createElement("img");
    openImg.className = "h5g-tc-img h5g-tc-img-open";
    openImg.alt = "";
    openImg.draggable = false;

    const onImgErr = (): void => {
      btn.classList.add("h5g-tc-fallback");
    };
    closedImg.addEventListener("error", onImgErr);
    openImg.addEventListener("error", onImgErr);
    cleanups.push(() => closedImg.removeEventListener("error", onImgErr));
    cleanups.push(() => openImg.removeEventListener("error", onImgErr));

    const fallbackBox = doc.createElement("span");
    fallbackBox.className = "h5g-tc-fallback-box";
    fallbackBox.setAttribute("aria-hidden", "true");

    visual.appendChild(closedImg);
    visual.appendChild(openImg);
    visual.appendChild(fallbackBox);

    const popup = doc.createElement("span");
    popup.className = "h5g-tc-popup";
    const popupTag = doc.createElement("span");
    popupTag.className = "h5g-tc-popup-tag";
    const popupName = doc.createElement("span");
    popupName.className = "h5g-tc-popup-name";
    popup.appendChild(popupTag);
    popup.appendChild(popupName);

    const label = doc.createElement("span");
    label.className = "h5g-tc-label";
    label.textContent = jewel.label;

    btn.appendChild(beam);
    btn.appendChild(glow);
    btn.appendChild(visual);
    btn.appendChild(popup);
    btn.appendChild(label);

    const chestIdx = i;
    const handleClick = (): void => onOpen(chestIdx);
    btn.addEventListener("click", handleClick);
    cleanups.push(() => btn.removeEventListener("click", handleClick));

    chests.push({ button: btn, closedImg, openImg, popupTag, popupName });
    row.appendChild(btn);
  }

  const keyDock = doc.createElement("div");
  keyDock.className = "h5g-tc-key-dock";

  const keyBtn = doc.createElement("button");
  keyBtn.type = "button";
  keyBtn.className = "h5g-tc-key";
  keyBtn.setAttribute("aria-label", "使用黄金钥匙开启宝箱");

  const keyImg = doc.createElement("img");
  keyImg.className = "h5g-tc-key-img";
  keyImg.alt = "";
  keyImg.draggable = false;
  const onKeyErr = (): void => {
    keyBtn.classList.add("h5g-tc-key-fb");
  };
  keyImg.addEventListener("error", onKeyErr);
  cleanups.push(() => keyImg.removeEventListener("error", onKeyErr));

  const keyFb = doc.createElement("span");
  keyFb.className = "h5g-tc-key-fallback";
  keyFb.textContent = "🗝️";
  keyFb.setAttribute("aria-hidden", "true");

  keyBtn.appendChild(keyImg);
  keyBtn.appendChild(keyFb);

  const handleKeyClick = (): void => onOpen();
  keyBtn.addEventListener("click", handleKeyClick);
  cleanups.push(() => keyBtn.removeEventListener("click", handleKeyClick));

  const tip = doc.createElement("div");
  tip.className = "h5g-tc-tip";
  tip.textContent = "点击任意宝石宝箱或黄金钥匙即可启封";

  keyDock.appendChild(keyBtn);
  keyDock.appendChild(tip);

  root.appendChild(row);
  root.appendChild(keyDock);

  container.textContent = "";
  container.appendChild(root);

  const applySkin = (skin: TreasureChestSkinConfig): void => {
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    root.style.setProperty("--tc-primary", skin.themePrimary);
    root.style.setProperty("--tc-accent", skin.accentColor);
    root.style.setProperty("--tc-bg-top", skin.themeBgTop);
    root.style.setProperty("--tc-bg-bottom", skin.themeBgBottom);
    root.classList.toggle("h5g-tc-transparent", skin.bgImage.trim().length > 0);

    const hasChests =
      skin.chestClosedImage.trim().length > 0 &&
      skin.chestOpenImage.trim().length > 0;
    for (const ref of chests) {
      if (hasChests) {
        ref.button.classList.remove("h5g-tc-fallback");
        ref.closedImg.src = skin.chestClosedImage;
        ref.openImg.src = skin.chestOpenImage;
      } else {
        ref.button.classList.add("h5g-tc-fallback");
        ref.closedImg.removeAttribute("src");
        ref.openImg.removeAttribute("src");
      }
    }

    if (skin.keyImage.trim().length > 0) {
      keyBtn.classList.remove("h5g-tc-key-fb");
      keyImg.src = skin.keyImage;
    } else {
      keyBtn.classList.add("h5g-tc-key-fb");
      keyImg.removeAttribute("src");
    }
  };

  const renderState = (state: TreasureChestState): void => {
    for (const ref of chests) {
      ref.button.classList.remove(
        "h5g-tc-shaking",
        "h5g-tc-opened",
        "h5g-tc-dim",
      );
    }
    keyBtn.classList.remove("h5g-tc-key-glide");

    if (state.kind === "idle") {
      tip.textContent = "点击任意宝石宝箱或黄金钥匙即可启封";
      return;
    }
    if (state.kind === "requesting") {
      for (let i = 0; i < chests.length; i += 1) {
        if (i !== state.selectedIndex) {
          chests[i]!.button.classList.add("h5g-tc-dim");
        }
      }
      tip.textContent = "黄金钥匙感应秘境中...";
      return;
    }

    const target = chests[state.targetIndex];
    const outcomeText = formatOutcome(state.outcome);
    if (target) {
      target.popupTag.textContent = outcomeText.tag;
      target.popupName.textContent = outcomeText.name;
    }
    for (let i = 0; i < chests.length; i += 1) {
      if (i !== state.targetIndex) {
        chests[i]!.button.classList.add("h5g-tc-dim");
      }
    }
    const keyOffsetX = (state.targetIndex - 1) * 108;
    keyBtn.style.setProperty("--tc-kx", `${keyOffsetX}px`);

    if (state.kind === "animating" && target) {
      void target.button.offsetWidth;
      target.button.classList.add("h5g-tc-shaking");
      keyBtn.classList.add("h5g-tc-key-glide");
      tip.textContent = "金钥插入锁孔，宝箱剧烈震动中...";
      return;
    }

    if (target) {
      target.button.classList.add("h5g-tc-opened");
    }
    tip.textContent =
      state.outcome.kind === "win"
        ? `开启宝藏【${outcomeText.name}】！可继续启封`
        : "深海祝福已收下，再选一座宝箱试试！";
  };

  applySkin(options.initialSkin);
  renderState(options.initialState);

  return {
    applySkin,
    renderState,
    destroy(): void {
      for (const fn of cleanups) fn();
      cleanups.length = 0;
      if (root.parentElement === container) {
        container.removeChild(root);
      }
    },
  };
}
