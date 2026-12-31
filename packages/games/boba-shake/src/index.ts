import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  BOBA_SHAKES_REQUIRED,
  BOBA_TOPPINGS,
  BOBA_TOPPING_MAP,
  BobaShakeController,
  type BobaToppingId,
} from "./controller.js";
import {
  bobaShakeManifest,
  resolveBobaShakeSkin,
  type BobaShakeSkinConfig,
} from "./manifest.js";

const KEY_TO_TOPPING: Readonly<Record<string, BobaToppingId>> = {
  Digit1: "pearl",
  Digit2: "taro",
  Digit3: "cheese",
  Digit4: "mango",
  Digit5: "matcha",
};

export const bobaShakeModule: GameModule = {
  manifest: bobaShakeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: BobaShakeSkinConfig = resolveBobaShakeSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top tea-shop order card
    const orderCard = doc.createElement("div");
    orderCard.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 12px;border-radius:16px;background:rgba(35,17,9,0.84);border:1.5px solid rgba(254,240,138,0.45);color:#FFFBEB;";

    const orderTop = doc.createElement("div");
    orderTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const orderTitle = doc.createElement("strong");
    orderTitle.style.cssText = "font-size:14px;font-weight:900;letter-spacing:0.2px;";
    const servedBadge = doc.createElement("span");
    servedBadge.style.cssText =
      "padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    orderTop.append(orderTitle, servedBadge);

    const recipeRow = doc.createElement("div");
    recipeRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const recipeSlots: HTMLDivElement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const slot = doc.createElement("div");
      slot.setAttribute("data-recipe-step", String(i));
      slot.style.cssText =
        "padding:6px 4px;border-radius:10px;text-align:center;font-size:12px;font-weight:800;transition:transform 0.12s,border-color 0.15s,background 0.15s;";
      recipeSlots.push(slot);
      recipeRow.appendChild(slot);
    }
    orderCard.append(orderTop, recipeRow);

    // Center interactive shaker cup stage
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:190px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;";

    const shakerBtn = doc.createElement("button");
    shakerBtn.type = "button";
    shakerBtn.setAttribute("data-role", "boba-shaker");
    shakerBtn.setAttribute("data-action", "shake-cup");
    shakerBtn.style.cssText =
      "position:relative;width:168px;height:168px;border-radius:28px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;box-shadow:0 14px 32px rgba(0,0,0,0.44);transition:transform 0.1s,border-color 0.18s,box-shadow 0.18s;";

    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:104px;height:104px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 14px rgba(0,0,0,0.38));";
    propImg.addEventListener("error", () => {
      propImg.style.display = "none";
      cupEmojiFallback.style.display = "flex";
    });
    propImg.addEventListener("load", () => {
      if (skin.propImage) {
        propImg.style.display = "block";
        cupEmojiFallback.style.display = "none";
      }
    });

    const cupEmojiFallback = doc.createElement("div");
    cupEmojiFallback.textContent = "🥤";
    cupEmojiFallback.style.cssText =
      "display:none;width:96px;height:96px;align-items:center;justify-content:center;font-size:58px;pointer-events:none;";

    const cupLayerRow = doc.createElement("div");
    cupLayerRow.style.cssText =
      "display:flex;align-items:center;justify-content:center;gap:5px;min-height:24px;pointer-events:none;";

    const shakePrompt = doc.createElement("span");
    shakePrompt.style.cssText =
      "font-size:12px;font-weight:900;padding:3px 10px;border-radius:999px;pointer-events:none;";

    shakerBtn.append(propImg, cupEmojiFallback, cupLayerRow, shakePrompt);

    // 3-step shake meter bar
    const shakeTrack = doc.createElement("div");
    shakeTrack.style.cssText =
      "width:210px;height:10px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;border:1px solid rgba(255,255,255,0.22);";
    const shakeFill = doc.createElement("div");
    shakeFill.style.cssText = "height:100%;width:0%;transition:width 0.12s ease-out;";
    shakeTrack.appendChild(shakeFill);

    stageWrap.append(shakerBtn, shakeTrack);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:7px 10px;border-radius:12px;background:rgba(35,17,9,0.82);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom 5 ingredient buttons
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:9px;border-radius:18px;background:rgba(35,17,9,0.86);border:1.5px solid rgba(254,240,138,0.36);";

    const toppingButtons: {
      readonly id: BobaToppingId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    BOBA_TOPPINGS.forEach((meta, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-topping", meta.id);
      btn.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px 2px;border-radius:12px;border:1.5px solid rgba(255,255,255,0.24);color:#FFFBEB;font-weight:800;cursor:pointer;transition:transform 0.08s,opacity 0.15s,border-color 0.15s;";
      const iconSpan = doc.createElement("span");
      iconSpan.textContent = meta.emoji;
      iconSpan.style.cssText = "font-size:20px;line-height:1.1;";
      const labelSpan = doc.createElement("span");
      labelSpan.textContent = meta.label;
      labelSpan.style.cssText = "font-size:10px;white-space:nowrap;";
      const keySpan = doc.createElement("span");
      keySpan.textContent = String(idx + 1);
      keySpan.style.cssText = "font-size:9px;opacity:0.7;";
      btn.append(iconSpan, labelSpan, keySpan);

      const handler = (): void => {
        if (!destroyed) ctrl.tapTopping(meta.id);
      };
      btn.addEventListener("click", handler);
      toppingButtons.push({ id: meta.id, button: btn, handler });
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
      shakerBtn.style.background = `radial-gradient(circle at 35% 28%, ${skin.themePrimary} 0%, ${skin.themeBgTop} 62%, ${skin.themeBgBottom} 100%)`;
      shakerBtn.style.border = `3px solid ${skin.accentColor}`;
      shakeFill.style.background = `linear-gradient(90deg, ${skin.accentColor}, ${skin.themePrimary})`;

      for (const item of toppingButtons) {
        item.button.style.background = `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.borderColor = skin.themePrimary;
      }

      if (skin.propImage) {
        propImg.src = skin.propImage;
        propImg.style.display = "block";
        cupEmojiFallback.style.display = "none";
      } else {
        propImg.removeAttribute("src");
        propImg.style.display = "none";
        cupEmojiFallback.style.display = "flex";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const order = ctrl.currentOrder;
      const playing = ctrl.phase === "playing";
      const readyShake = ctrl.isReadyToShake;

      orderTitle.textContent = `客单：${order.name}`;
      servedBadge.textContent = `已出 ${ctrl.cupsServed} 杯 · ${ctrl.combo} 连击`;

      order.toppings.forEach((toppingId, idx) => {
        const slot = recipeSlots[idx];
        if (!slot) return;
        const meta = BOBA_TOPPING_MAP[toppingId];
        const done = idx < ctrl.addedToppings.length;
        const isNext = idx === ctrl.addedToppings.length && playing;
        slot.textContent = done
          ? `✓ ${meta.emoji}${meta.label}`
          : `${idx + 1}. ${meta.emoji}${meta.label}`;
        slot.style.background = done
          ? "rgba(74, 222, 128, 0.24)"
          : isNext
            ? skin.accentColor
            : "rgba(255,255,255,0.08)";
        slot.style.color = isNext ? skin.themeBgBottom : "#FFFBEB";
        slot.style.border = done
          ? "1.5px solid #4ADE80"
          : isNext
            ? `2px solid ${skin.themePrimary}`
            : "1px dashed rgba(255,255,255,0.28)";
        slot.style.transform = isNext ? "scale(1.04)" : "scale(1)";
      });

      cupLayerRow.textContent =
        ctrl.addedToppings.length > 0
          ? ctrl.addedToppings.map((id) => BOBA_TOPPING_MAP[id].emoji).join(" ")
          : "空杯待加料";

      const tiltDeg = readyShake ? ctrl.shakeDirection * 10 : 0;
      const scale = readyShake ? 1.04 : 1;
      shakerBtn.style.transform = `rotate(${tiltDeg}deg) scale(${scale})`;
      shakerBtn.style.boxShadow = readyShake
        ? `0 0 28px ${skin.accentColor}`
        : "0 14px 32px rgba(0,0,0,0.44)";
      shakerBtn.disabled = !playing;
      shakerBtn.style.opacity = playing ? "1" : "0.62";

      shakePrompt.textContent = readyShake
        ? `摇一摇出杯 (${ctrl.shakeCount}/${BOBA_SHAKES_REQUIRED})`
        : `已加料 ${ctrl.addedToppings.length}/3`;
      shakePrompt.style.background = readyShake ? skin.accentColor : "rgba(35,17,9,0.72)";
      shakePrompt.style.color = readyShake ? skin.themeBgBottom : "#FEF08A";

      const shakePct = Math.min(100, (ctrl.shakeCount / BOBA_SHAKES_REQUIRED) * 100);
      shakeFill.style.width = `${shakePct}%`;

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      const expected = ctrl.expectedTopping;
      for (const item of toppingButtons) {
        const highlight = playing && expected === item.id;
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? (readyShake ? "0.55" : "1") : "0.5";
        item.button.style.borderColor = highlight ? skin.accentColor : skin.themePrimary;
        item.button.style.boxShadow = highlight ? `0 0 12px ${skin.accentColor}` : "none";
      }
    };

    const ctrl = new BobaShakeController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onShakeClick = (): void => {
      if (!destroyed) ctrl.shakeCup();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const mapped = KEY_TO_TOPPING[e.code];
      if (mapped) {
        e.preventDefault();
        ctrl.tapTopping(mapped);
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.shakeCup();
      }
    };

    shakerBtn.addEventListener("click", onShakeClick);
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
        skin = resolveBobaShakeSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        shakerBtn.removeEventListener("click", onShakeClick);
        for (const item of toppingButtons) {
          item.button.removeEventListener("click", item.handler);
        }
        win?.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_BOBA_SHAKE_SKIN,
  bobaShakeEngineParamsSchema,
  engineParamsSchema,
  bobaShakeManifest,
  resolveBobaShakeSkin,
  type BobaShakeEngineParams,
  type BobaShakeSkinConfig,
} from "./manifest.js";
export {
  BOBA_COMBO_BONUS_STEP,
  BOBA_CUP_BASE_POINTS,
  BOBA_MAX_COMBO_BONUS,
  BOBA_ORDERS,
  BOBA_SHAKES_REQUIRED,
  BOBA_TOPPINGS,
  BOBA_TOPPING_MAP,
  BobaShakeController,
  type BobaOrderTemplate,
  type BobaShakeOutcome,
  type BobaToppingId,
  type BobaToppingMeta,
  type BobaToppingOutcome,
} from "./controller.js";
