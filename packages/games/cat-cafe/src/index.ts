import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  CAT_TREAT_MAP,
  CAT_TREATS,
  CatCafeController,
  type CatTreatId,
} from "./controller.js";
import {
  catCafeManifest,
  resolveCatCafeSkin,
  type CatCafeSkinConfig,
} from "./manifest.js";

interface SeatCardRefs {
  readonly card: HTMLDivElement;
  readonly bubble: HTMLDivElement;
  readonly avatarRing: HTMLDivElement;
  readonly avatarImg: HTMLImageElement;
  readonly avatarFallback: HTMLSpanElement;
  readonly catLabel: HTMLSpanElement;
  readonly patienceFill: HTMLDivElement;
  readonly moodTag: HTMLDivElement;
}

export const catCafeModule: GameModule = {
  manifest: catCafeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: CatCafeSkinConfig = resolveCatCafeSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 12px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top cafe counter banner
    const counterHeader = doc.createElement("div");
    counterHeader.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border-radius:14px;background:rgba(43,10,34,0.78);border:1.5px solid rgba(253,224,71,0.4);color:#FFFBEB;font-size:12px;font-weight:800;";
    const servedText = doc.createElement("span");
    const comboText = doc.createElement("span");
    counterHeader.append(servedText, comboText);

    // 2x2 Grid of 4 cozy cat counter seats
    const seatGrid = doc.createElement("div");
    seatGrid.style.cssText =
      "flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:center;";

    const seatRefs: SeatCardRefs[] = [];
    for (let i = 0; i < 4; i += 1) {
      const card = doc.createElement("div");
      card.setAttribute("data-seat-index", String(i));
      card.style.cssText =
        "position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px 9px;border-radius:18px;background:rgba(43,10,34,0.82);border:1.5px solid rgba(255,255,255,0.2);box-shadow:0 8px 20px rgba(0,0,0,0.32);transition:transform 0.14s,border-color 0.14s;";

      const bubble = doc.createElement("div");
      bubble.style.cssText =
        "padding:4px 10px;border-radius:999px;font-size:13px;font-weight:900;color:#2B0A22;box-shadow:0 3px 10px rgba(0,0,0,0.25);white-space:nowrap;";

      const avatarRing = doc.createElement("div");
      avatarRing.style.cssText =
        "position:relative;width:62px;height:62px;border-radius:999px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.12);border:2.5px solid #FDE047;";

      const avatarImg = doc.createElement("img");
      avatarImg.alt = "";
      avatarImg.draggable = false;
      avatarImg.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";

      const avatarFallback = doc.createElement("span");
      avatarFallback.textContent = "🐱";
      avatarFallback.style.cssText = "font-size:32px;line-height:1;display:none;";

      avatarImg.addEventListener("error", () => {
        avatarImg.style.display = "none";
        avatarFallback.style.display = "inline";
      });
      avatarImg.addEventListener("load", () => {
        if (skin.catImage) {
          avatarImg.style.display = "block";
          avatarFallback.style.display = "none";
        }
      });

      avatarRing.append(avatarImg, avatarFallback);

      const catLabel = doc.createElement("span");
      catLabel.style.cssText = "font-size:11px;font-weight:800;color:#FCE7F3;";

      const patienceTrack = doc.createElement("div");
      patienceTrack.style.cssText =
        "width:100%;height:7px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;";
      const patienceFill = doc.createElement("div");
      patienceFill.style.cssText =
        "height:100%;width:100%;border-radius:999px;transition:width 0.1s linear,background-color 0.15s;";
      patienceTrack.appendChild(patienceFill);

      const moodTag = doc.createElement("div");
      moodTag.style.cssText =
        "position:absolute;inset:0;border-radius:16px;display:none;align-items:center;justify-content:center;font-size:15px;font-weight:900;background:rgba(43,10,34,0.82);";

      card.append(bubble, avatarRing, catLabel, patienceTrack, moodTag);
      seatGrid.appendChild(card);
      seatRefs.push({
        card,
        bubble,
        avatarRing,
        avatarImg,
        avatarFallback,
        catLabel,
        patienceFill,
        moodTag,
      });
    }

    // Status message
    const statusLine = doc.createElement("div");
    statusLine.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:6px 10px;border-radius:12px;background:rgba(43,10,34,0.78);border:1px solid rgba(255,255,255,0.18);color:#FEF9C3;";

    // Bottom 4 treat trays
    const trayRow = doc.createElement("div");
    trayRow.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;";

    const trayButtons: HTMLButtonElement[] = [];
    CAT_TREATS.forEach((treat, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-treat", treat.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:66px;border-radius:16px;border:2px solid rgba(253,224,71,0.55);background:rgba(43,10,34,0.88);color:#FFFBEB;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,0.34);transition:transform 0.1s,border-color 0.15s;";
      const iconEl = doc.createElement("span");
      iconEl.textContent = treat.icon;
      iconEl.style.cssText = "font-size:24px;line-height:1;";
      const lblEl = doc.createElement("span");
      lblEl.textContent = treat.label;
      lblEl.style.cssText = "font-size:11px;font-weight:800;white-space:nowrap;";
      btn.append(iconEl, lblEl);
      btn.addEventListener("click", () => {
        if (!destroyed) ctrl.serveTreat(treat.id);
      });
      btn.setAttribute("aria-label", `送上${treat.label} (${idx + 1})`);
      trayButtons.push(btn);
      trayRow.appendChild(btn);
    });

    root.append(counterHeader, seatGrid, statusLine, trayRow);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      counterHeader.style.borderColor = skin.accentColor;
      comboText.style.color = skin.accentColor;

      seatRefs.forEach((ref) => {
        ref.avatarRing.style.borderColor = skin.accentColor;
        ref.bubble.style.background = `linear-gradient(135deg, ${skin.accentColor}, #FEF08A)`;
        ref.bubble.style.color = skin.themeBgBottom;

        if (skin.catImage) {
          ref.avatarImg.src = skin.catImage;
          ref.avatarImg.style.display = "block";
          ref.avatarFallback.style.display = "none";
        } else {
          ref.avatarImg.removeAttribute("src");
          ref.avatarImg.style.display = "none";
          ref.avatarFallback.style.display = "inline";
        }
      });

      trayButtons.forEach((btn) => {
        btn.style.borderColor = skin.accentColor;
        btn.style.background = `linear-gradient(180deg, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
        btn.style.boxShadow = `0 6px 16px rgba(0,0,0,0.34), inset 0 1px 0 ${skin.themePrimary}`;
      });
    };

    const syncView = (): void => {
      if (destroyed) return;
      servedText.textContent = `已喂饱萌猫 ${ctrl.servedCount} 只`;
      comboText.textContent = ctrl.combo >= 2 ? `呼噜 ${ctrl.combo} 连击!` : "按气泡点击餐盘";

      statusLine.textContent = ctrl.statusText;
      statusLine.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusLine.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FEF9C3";

      ctrl.seats.forEach((seat, idx) => {
        const ref = seatRefs[idx];
        if (!ref) return;
        const treat = CAT_TREAT_MAP[seat.treat];
        const ratio = Math.max(0, Math.min(1, seat.patienceMs / Math.max(1, seat.maxPatienceMs)));
        const urgent = seat.mood === "waiting" && ratio <= 0.3;

        ref.bubble.textContent = `${treat.icon} ${treat.label}`;
        ref.catLabel.textContent = seat.catName;
        ref.patienceFill.style.width = `${Math.round(ratio * 100)}%`;
        ref.patienceFill.style.backgroundColor =
          ratio > 0.55 ? "#34D399" : ratio > 0.3 ? skin.accentColor : "#F43F5E";
        ref.card.style.borderColor =
          seat.mood === "happy"
            ? skin.accentColor
            : urgent
              ? "#F43F5E"
              : "rgba(255,255,255,0.22)";

        if (seat.mood === "happy") {
          ref.moodTag.style.display = "flex";
          ref.moodTag.style.color = skin.accentColor;
          ref.moodTag.textContent = `💕 呼噜 +${seat.lastGain}!`;
        } else if (seat.mood === "angry") {
          ref.moodTag.style.display = "flex";
          ref.moodTag.style.color = "#FDA4AF";
          ref.moodTag.textContent = "😿 等急啦";
        } else {
          ref.moodTag.style.display = "none";
        }
      });

      const active = ctrl.phase === "playing";
      trayButtons.forEach((btn) => {
        btn.disabled = !active;
        btn.style.opacity = active ? "1" : "0.55";
      });
    };

    const ctrl = new CatCafeController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const keyMap: Readonly<Record<string, CatTreatId>> = {
      Digit1: "fish",
      Digit2: "milk",
      Digit3: "cake",
      Digit4: "matcha",
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const target = e.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      const treat = keyMap[e.code];
      if (treat) {
        e.preventDefault();
        ctrl.serveTreat(treat);
      }
    };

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
        if (destroyed) return;
        skin = resolveCatCafeSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_CAT_CAFE_SKIN,
  catCafeEngineParamsSchema,
  engineParamsSchema,
  catCafeManifest,
  resolveCatCafeSkin,
  type CatCafeEngineParams,
  type CatCafeSkinConfig,
} from "./manifest.js";
export {
  CAT_TREATS,
  CAT_TREAT_MAP,
  CatCafeController,
  type CatCounterSeat,
  type CatSeatMood,
  type CatTreatId,
  type CatTreatMeta,
} from "./controller.js";
