import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  DIMSUM_ITEMS,
  DIMSUM_ITEM_MAP,
  DimsumSteamController,
  type DimsumItemId,
} from "./controller.js";
import {
  dimsumSteamManifest,
  resolveDimsumSteamSkin,
  type DimsumSteamSkinConfig,
} from "./manifest.js";

const KEY_TO_DIMSUM: Readonly<Record<string, DimsumItemId>> = {
  Digit1: "har-gow",
  Digit2: "siu-mai",
  Digit3: "char-siu",
  Digit4: "egg-tart",
  Digit5: "phoenix-claw",
};

export const dimsumSteamModule: GameModule = {
  manifest: dimsumSteamManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: DimsumSteamSkinConfig = resolveDimsumSteamSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top Cantonese tea-house order card
    const orderCard = doc.createElement("div");
    orderCard.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 12px;border-radius:16px;background:rgba(31,14,8,0.86);border:1.5px solid rgba(254,240,138,0.45);color:#FFFBEB;";

    const orderTop = doc.createElement("div");
    orderTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const orderTitle = doc.createElement("strong");
    orderTitle.style.cssText = "font-size:13px;font-weight:900;letter-spacing:0.2px;";
    const orderBadges = doc.createElement("div");
    orderBadges.style.cssText = "display:flex;align-items:center;gap:5px;";
    const rushBadge = doc.createElement("span");
    rushBadge.style.cssText =
      "display:none;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:900;background:#EF4444;color:#FFFBEB;white-space:nowrap;";
    const servedBadge = doc.createElement("span");
    servedBadge.style.cssText =
      "padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    orderBadges.append(rushBadge, servedBadge);
    orderTop.append(orderTitle, orderBadges);

    const recipeRow = doc.createElement("div");
    recipeRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const recipeSlots: {
      readonly wrap: HTMLDivElement;
      readonly badge: HTMLSpanElement;
      readonly label: HTMLSpanElement;
    }[] = [];

    for (let i = 0; i < 3; i += 1) {
      const wrap = doc.createElement("div");
      wrap.setAttribute("data-order-slot", String(i));
      wrap.style.cssText =
        "display:flex;align-items:center;justify-content:center;gap:5px;padding:6px 4px;border-radius:10px;font-size:12px;font-weight:800;transition:transform 0.12s,border-color 0.15s,background 0.15s;";
      const badge = doc.createElement("span");
      badge.style.cssText =
        "width:22px;height:22px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;flex-shrink:0;";
      const label = doc.createElement("span");
      label.style.cssText = "white-space:nowrap;";
      wrap.append(badge, label);
      recipeSlots.push({ wrap, badge, label });
      recipeRow.appendChild(wrap);
    }
    orderCard.append(orderTop, recipeRow);

    // Center bamboo steamer tray + serve button
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:190px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;";

    const steamerDeck = doc.createElement("div");
    steamerDeck.setAttribute("data-role", "dimsum-steamer");
    steamerDeck.style.cssText =
      "position:relative;width:196px;height:142px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-shadow:0 14px 32px rgba(0,0,0,0.44);transition:transform 0.12s,box-shadow 0.18s;";

    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:74px;height:74px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.4));";
    propImg.addEventListener("error", () => {
      propImg.style.display = "none";
      propFallback.style.display = "flex";
    });
    propImg.addEventListener("load", () => {
      if (skin.propImage) {
        propImg.style.display = "block";
        propFallback.style.display = "none";
      }
    });

    const propFallback = doc.createElement("div");
    propFallback.textContent = "笼";
    propFallback.style.cssText =
      "display:none;width:64px;height:64px;border-radius:999px;align-items:center;justify-content:center;font-size:28px;font-weight:900;background:rgba(254,240,138,0.2);color:#FEF08A;border:2px solid #FEF08A;pointer-events:none;";

    const basketRow = doc.createElement("div");
    basketRow.style.cssText =
      "display:flex;align-items:center;justify-content:center;gap:8px;min-height:34px;";
    const basketChips: HTMLSpanElement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const chip = doc.createElement("span");
      chip.setAttribute("data-basket-slot", String(i));
      chip.style.cssText =
        "width:32px;height:32px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;transition:transform 0.12s,background 0.15s;";
      basketChips.push(chip);
      basketRow.appendChild(chip);
    }

    steamerDeck.append(propImg, propFallback, basketRow);

    const serveBtn = doc.createElement("button");
    serveBtn.type = "button";
    serveBtn.setAttribute("data-action", "serve-dimsum");
    serveBtn.style.cssText =
      "width:220px;height:42px;border-radius:999px;border:none;font-size:14px;font-weight:900;cursor:pointer;letter-spacing:0.5px;box-shadow:0 8px 20px rgba(0,0,0,0.36);transition:transform 0.1s,opacity 0.15s,box-shadow 0.15s;";
    stageWrap.append(steamerDeck, serveBtn);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:7px 10px;border-radius:12px;background:rgba(31,14,8,0.84);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom 5 dim sum buttons with crisp colored circular badges
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:9px;border-radius:18px;background:rgba(31,14,8,0.88);border:1.5px solid rgba(254,240,138,0.36);";

    const itemButtons: {
      readonly id: DimsumItemId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    DIMSUM_ITEMS.forEach((meta, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-dimsum", meta.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:7px 2px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.24);color:#FFFBEB;font-weight:800;cursor:pointer;transition:transform 0.08s,opacity 0.15s,border-color 0.15s;";

      const circle = doc.createElement("span");
      circle.textContent = meta.badgeChar;
      circle.style.cssText = `width:28px;height:28px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;background:${meta.badgeBg};color:${meta.badgeColor};box-shadow:0 3px 8px rgba(0,0,0,0.32);`;

      const labelSpan = doc.createElement("span");
      labelSpan.textContent = meta.label;
      labelSpan.style.cssText = "font-size:10px;white-space:nowrap;";

      const keySpan = doc.createElement("span");
      keySpan.textContent = String(idx + 1);
      keySpan.style.cssText = "font-size:9px;opacity:0.7;";

      btn.append(circle, labelSpan, keySpan);

      const handler = (): void => {
        if (!destroyed) ctrl.pickItem(meta.id);
      };
      btn.addEventListener("click", handler);
      itemButtons.push({ id: meta.id, button: btn, handler });
      controlsWrap.appendChild(btn);
    });

    root.append(orderCard, stageWrap, statusBar, controlsWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      orderCard.style.borderColor = skin.accentColor;
      controlsWrap.style.borderColor = skin.accentColor;
      servedBadge.style.background = skin.accentColor;
      servedBadge.style.color = skin.themeBgBottom;
      steamerDeck.style.background = `radial-gradient(circle at 35% 28%, ${skin.themePrimary} 0%, ${skin.themeBgTop} 62%, ${skin.themeBgBottom} 100%)`;
      steamerDeck.style.border = `2.5px solid ${skin.accentColor}`;
      serveBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      serveBtn.style.color = skin.themeBgBottom;

      for (const item of itemButtons) {
        item.button.style.background = `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.borderColor = skin.themePrimary;
      }

      if (skin.propImage) {
        propImg.src = skin.propImage;
        propImg.style.display = "block";
        propFallback.style.display = "none";
      } else {
        propImg.removeAttribute("src");
        propImg.style.display = "none";
        propFallback.style.display = "flex";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const order = ctrl.currentOrder;
      const playing = ctrl.phase === "playing";
      const readyServe = ctrl.isReadyToServe;
      const neededSet = new Set<DimsumItemId>(ctrl.remainingNeeded);

      orderTitle.textContent = `客单：${order.name}`;
      servedBadge.textContent = `已出 ${ctrl.basketsServed} 笼 · ${ctrl.combo} 连击`;

      if (order.isRush && ctrl.rushRemainingMs > 0) {
        rushBadge.style.display = "inline-block";
        rushBadge.textContent = `加急 ${(ctrl.rushRemainingMs / 1000).toFixed(1)}s`;
      } else {
        rushBadge.style.display = "none";
      }

      order.items.forEach((itemId, idx) => {
        const slot = recipeSlots[idx];
        if (!slot) return;
        const meta = DIMSUM_ITEM_MAP[itemId];
        const done = ctrl.filledSlots[idx] === true;
        slot.badge.textContent = done ? "✓" : meta.badgeChar;
        slot.badge.style.background = done ? "#4ADE80" : meta.badgeBg;
        slot.badge.style.color = done ? "#052E16" : meta.badgeColor;
        slot.label.textContent = meta.label;
        slot.wrap.style.background = done
          ? "rgba(74, 222, 128, 0.2)"
          : "rgba(255, 255, 255, 0.08)";
        slot.wrap.style.border = done
          ? "1.5px solid #4ADE80"
          : `1.5px dashed ${skin.accentColor}`;
        slot.wrap.style.color = "#FFFBEB";
      });

      basketChips.forEach((chip, idx) => {
        const placedId = ctrl.steamerItems[idx];
        if (placedId) {
          const meta = DIMSUM_ITEM_MAP[placedId];
          chip.textContent = meta.badgeChar;
          chip.style.background = meta.badgeBg;
          chip.style.color = meta.badgeColor;
          chip.style.border = "2px solid #FFFBEB";
          chip.style.transform = "scale(1.06)";
        } else {
          chip.textContent = String(idx + 1);
          chip.style.background = "rgba(31,14,8,0.55)";
          chip.style.color = "rgba(254,240,138,0.65)";
          chip.style.border = "1.5px dashed rgba(254,240,138,0.45)";
          chip.style.transform = "scale(1)";
        }
      });

      steamerDeck.style.transform = readyServe ? "scale(1.04)" : "scale(1)";
      steamerDeck.style.boxShadow = readyServe
        ? `0 0 28px ${skin.accentColor}`
        : "0 14px 32px rgba(0,0,0,0.44)";

      serveBtn.textContent = readyServe
        ? "揭盖出笼（热气上桌）"
        : `揭盖出笼（已装 ${ctrl.steamerItems.length}/3）`;
      serveBtn.disabled = !playing;
      serveBtn.style.opacity = playing ? (readyServe ? "1" : "0.7") : "0.5";
      serveBtn.style.boxShadow =
        playing && readyServe ? `0 0 20px ${skin.accentColor}` : "0 8px 20px rgba(0,0,0,0.36)";

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      for (const item of itemButtons) {
        const highlight = playing && !readyServe && neededSet.has(item.id);
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? (readyServe ? "0.55" : "1") : "0.5";
        item.button.style.borderColor = highlight ? skin.accentColor : skin.themePrimary;
        item.button.style.boxShadow = highlight ? `0 0 10px ${skin.accentColor}` : "none";
      }
    };

    const ctrl = new DimsumSteamController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onServeClick = (): void => {
      if (!destroyed) ctrl.serveSteamer();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mapped = KEY_TO_DIMSUM[e.code];
      if (mapped) {
        e.preventDefault();
        ctrl.pickItem(mapped);
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.serveSteamer();
      }
    };

    serveBtn.addEventListener("click", onServeClick);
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
      setMuted(_muted: boolean): void {
        if (destroyed) return;
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveDimsumSteamSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        serveBtn.removeEventListener("click", onServeClick);
        for (const item of itemButtons) {
          item.button.removeEventListener("click", item.handler);
        }
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_DIMSUM_STEAM_SKIN,
  dimsumSteamEngineParamsSchema,
  engineParamsSchema,
  dimsumSteamManifest,
  resolveDimsumSteamSkin,
  type DimsumSteamEngineParams,
  type DimsumSteamSkinConfig,
} from "./manifest.js";
export {
  DIMSUM_BASE_POINTS,
  DIMSUM_COMBO_STEP,
  DIMSUM_ITEMS,
  DIMSUM_ITEM_MAP,
  DIMSUM_MAX_COMBO_BONUS,
  DIMSUM_ORDERS,
  DIMSUM_RUSH_BONUS,
  DIMSUM_RUSH_WINDOW_MS,
  DimsumSteamController,
  type DimsumItemId,
  type DimsumItemMeta,
  type DimsumOrderTemplate,
  type DimsumPickOutcome,
  type DimsumServeOutcome,
} from "./controller.js";
