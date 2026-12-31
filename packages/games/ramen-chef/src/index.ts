import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  RAMEN_BROTHS,
  RAMEN_BROTH_MAP,
  RAMEN_RUSH_WINDOW_MS,
  RAMEN_TOPPINGS,
  RAMEN_TOPPING_MAP,
  RamenChefController,
  type RamenBrothId,
  type RamenToppingId,
} from "./controller.js";
import {
  ramenChefManifest,
  resolveRamenChefSkin,
  type RamenChefSkinConfig,
} from "./manifest.js";

const KEY_TO_BROTH: Readonly<Record<string, RamenBrothId>> = {
  Digit1: "tonkotsu",
  Digit2: "miso",
  Digit3: "spicy",
};

const KEY_TO_TOPPING: Readonly<Record<string, RamenToppingId>> = {
  KeyQ: "chashu",
  KeyW: "egg",
  KeyE: "nori",
  KeyR: "bamboo",
};

export const ramenChefModule: GameModule = {
  manifest: ramenChefManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: RamenChefSkinConfig = resolveRamenChefSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top order card
    const orderCard = doc.createElement("div");
    orderCard.style.cssText =
      "display:flex;flex-direction:column;gap:6px;padding:9px 12px;border-radius:16px;background:rgba(31,9,8,0.86);border:1.5px solid rgba(250,204,21,0.45);color:#FFFBEB;";

    const orderHeader = doc.createElement("div");
    orderHeader.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const orderTitle = doc.createElement("strong");
    orderTitle.style.cssText = "font-size:14px;font-weight:900;";
    const orderRight = doc.createElement("div");
    orderRight.style.cssText = "display:flex;align-items:center;gap:6px;";
    const rushPill = doc.createElement("span");
    rushPill.style.cssText =
      "display:none;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:900;background:#FACC15;color:#1F0908;";
    const servedBadge = doc.createElement("span");
    servedBadge.style.cssText =
      "padding:3px 8px;border-radius:999px;font-size:11px;font-weight:900;white-space:nowrap;";
    orderRight.append(rushPill, servedBadge);
    orderHeader.append(orderTitle, orderRight);

    const reqRow = doc.createElement("div");
    reqRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const reqBrothChip = doc.createElement("div");
    const reqTop1Chip = doc.createElement("div");
    const reqTop2Chip = doc.createElement("div");
    for (const chip of [reqBrothChip, reqTop1Chip, reqTop2Chip]) {
      chip.style.cssText =
        "padding:5px 4px;border-radius:10px;text-align:center;font-size:12px;font-weight:800;";
    }
    reqRow.append(reqBrothChip, reqTop1Chip, reqTop2Chip);

    const rushTrack = doc.createElement("div");
    rushTrack.style.cssText =
      "display:none;width:100%;height:5px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden;";
    const rushFill = doc.createElement("div");
    rushFill.style.cssText = "height:100%;width:100%;transition:width 0.08s linear;";
    rushTrack.appendChild(rushFill);

    orderCard.append(orderHeader, reqRow, rushTrack);

    // Center ramen bowl display
    const stageWrap = doc.createElement("div");
    stageWrap.style.cssText =
      "position:relative;flex:1;min-height:142px;display:flex;align-items:center;justify-content:center;";

    const bowlStation = doc.createElement("div");
    bowlStation.setAttribute("data-role", "ramen-bowl");
    bowlStation.style.cssText =
      "position:relative;width:188px;height:142px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-shadow:0 12px 28px rgba(0,0,0,0.44);transition:border-color 0.18s,box-shadow 0.18s;";

    const propImg = doc.createElement("img");
    propImg.alt = "";
    propImg.draggable = false;
    propImg.style.cssText =
      "width:88px;height:88px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 5px 12px rgba(0,0,0,0.4));";
    propImg.addEventListener("error", () => {
      propImg.style.display = "none";
      bowlFallback.style.display = "flex";
    });
    propImg.addEventListener("load", () => {
      if (skin.propImage) {
        propImg.style.display = "block";
        bowlFallback.style.display = "none";
      }
    });

    const bowlFallback = doc.createElement("div");
    bowlFallback.textContent = "🍜";
    bowlFallback.style.cssText =
      "display:none;width:84px;height:84px;align-items:center;justify-content:center;font-size:52px;pointer-events:none;";

    const bowlSummary = doc.createElement("div");
    bowlSummary.style.cssText =
      "font-size:11px;font-weight:800;padding:3px 10px;border-radius:999px;background:rgba(31,9,8,0.78);color:#FEF3C7;max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";

    bowlStation.append(propImg, bowlFallback, bowlSummary);
    stageWrap.appendChild(bowlStation);

    // Status bar
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:6px 10px;border-radius:12px;background:rgba(31,9,8,0.84);border:1px solid rgba(255,255,255,0.18);color:#FFFBEB;";

    // Bottom kitchen counter controls
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:flex;flex-direction:column;gap:7px;padding:9px 10px;border-radius:18px;background:rgba(31,9,8,0.88);border:1.5px solid rgba(250,204,21,0.36);";

    const brothRow = doc.createElement("div");
    brothRow.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
    const brothButtons: {
      readonly id: RamenBrothId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    RAMEN_BROTHS.forEach((broth, idx) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-broth", broth.id);
      btn.style.cssText =
        "height:38px;border-radius:11px;border:1.5px solid rgba(255,255,255,0.22);color:#FFFBEB;font-size:12px;font-weight:900;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;";
      btn.textContent = `${broth.emoji} ${broth.label} (${idx + 1})`;
      const handler = (): void => {
        if (!destroyed) ctrl.selectBroth(broth.id);
      };
      btn.addEventListener("click", handler);
      brothButtons.push({ id: broth.id, button: btn, handler });
      brothRow.appendChild(btn);
    });

    const toppingRow = doc.createElement("div");
    toppingRow.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;";
    const toppingButtons: {
      readonly id: RamenToppingId;
      readonly button: HTMLButtonElement;
      readonly handler: () => void;
    }[] = [];

    RAMEN_TOPPINGS.forEach((top) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-topping", top.id);
      btn.style.cssText =
        "height:38px;border-radius:11px;border:1.5px solid rgba(255,255,255,0.22);color:#FFFBEB;font-size:11px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:3px;";
      btn.textContent = `${top.emoji}${top.label}`;
      const handler = (): void => {
        if (!destroyed) ctrl.toggleTopping(top.id);
      };
      btn.addEventListener("click", handler);
      toppingButtons.push({ id: top.id, button: btn, handler });
      toppingRow.appendChild(btn);
    });

    const serveBtn = doc.createElement("button");
    serveBtn.type = "button";
    serveBtn.setAttribute("data-action", "serve-ramen");
    serveBtn.style.cssText =
      "width:100%;height:44px;border:none;border-radius:999px;font-size:15px;font-weight:900;cursor:pointer;box-shadow:0 8px 18px rgba(0,0,0,0.36);transition:opacity 0.15s,transform 0.08s;";

    controlsWrap.append(brothRow, toppingRow, serveBtn);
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
      rushFill.style.background = `linear-gradient(90deg, ${skin.accentColor}, ${skin.themePrimary})`;
      bowlStation.style.background = `radial-gradient(circle, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
      bowlStation.style.border = `3px solid ${skin.accentColor}`;
      serveBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      serveBtn.style.color = skin.themeBgBottom;

      if (skin.propImage) {
        propImg.src = skin.propImage;
        propImg.style.display = "block";
        bowlFallback.style.display = "none";
      } else {
        propImg.removeAttribute("src");
        propImg.style.display = "none";
        bowlFallback.style.display = "flex";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const order = ctrl.currentOrder;
      const playing = ctrl.phase === "playing";

      orderTitle.textContent = `客单：${order.name}`;
      servedBadge.textContent = `${ctrl.bowlsServed} 碗 · ${ctrl.combo} 连击`;

      if (order.isRush && ctrl.rushRemainingMs > 0) {
        rushPill.style.display = "inline-block";
        rushPill.textContent = `🔥 加急 +10`;
        rushTrack.style.display = "block";
        rushFill.style.width = `${Math.max(0, Math.min(100, (ctrl.rushRemainingMs / RAMEN_RUSH_WINDOW_MS) * 100))}%`;
      } else {
        rushPill.style.display = "none";
        rushTrack.style.display = "none";
      }

      const brothMeta = RAMEN_BROTH_MAP[order.broth];
      const brothOk = ctrl.selectedBroth === order.broth;
      reqBrothChip.textContent = `${brothOk ? "✓ " : ""}${brothMeta.emoji}${brothMeta.label}`;
      reqBrothChip.style.background = brothOk ? "rgba(74,222,128,0.24)" : "rgba(255,255,255,0.08)";
      reqBrothChip.style.border = brothOk ? "1.5px solid #4ADE80" : `1px dashed ${skin.accentColor}`;

      const topChips = [reqTop1Chip, reqTop2Chip];
      order.toppings.forEach((topId, idx) => {
        const chip = topChips[idx];
        if (!chip) return;
        const meta = RAMEN_TOPPING_MAP[topId];
        const hasTop = ctrl.selectedToppings.includes(topId);
        chip.textContent = `${hasTop ? "✓ " : ""}${meta.emoji}${meta.label}`;
        chip.style.background = hasTop ? "rgba(74,222,128,0.24)" : "rgba(255,255,255,0.08)";
        chip.style.border = hasTop ? "1.5px solid #4ADE80" : "1px dashed rgba(255,255,255,0.3)";
      });

      const brothText = ctrl.selectedBroth
        ? `${RAMEN_BROTH_MAP[ctrl.selectedBroth].emoji}${RAMEN_BROTH_MAP[ctrl.selectedBroth].label}`
        : "未选汤底";
      const topText =
        ctrl.selectedToppings.length > 0
          ? ctrl.selectedToppings.map((id) => RAMEN_TOPPING_MAP[id].emoji).join(" ")
          : "未加配菜";
      bowlSummary.textContent = `${brothText} · ${topText}`;
      bowlStation.style.boxShadow = ctrl.isBowlReady
        ? `0 0 24px ${skin.accentColor}`
        : "0 12px 28px rgba(0,0,0,0.44)";

      for (const item of brothButtons) {
        const active = ctrl.selectedBroth === item.id;
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? "1" : "0.52";
        item.button.style.background = active
          ? skin.themePrimary
          : `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.borderColor = active ? skin.accentColor : "rgba(255,255,255,0.22)";
      }

      for (const item of toppingButtons) {
        const active = ctrl.selectedToppings.includes(item.id);
        item.button.disabled = !playing;
        item.button.style.opacity = playing ? "1" : "0.52";
        item.button.style.background = active
          ? skin.accentColor
          : `linear-gradient(180deg, ${skin.themeBgTop}, ${skin.themeBgBottom})`;
        item.button.style.color = active ? skin.themeBgBottom : "#FFFBEB";
        item.button.style.borderColor = active ? "#FFFFFF" : skin.themePrimary;
      }

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.18)";
      statusBar.style.color = ctrl.statusTone === "bad" ? "#FECDD3" : "#FFFBEB";

      serveBtn.disabled = !playing;
      serveBtn.style.opacity = playing ? (ctrl.isBowlReady ? "1" : "0.78") : "0.5";
      serveBtn.textContent = playing
        ? ctrl.isBowlReady
          ? "热腾腾上餐！（空格 / 轻点）"
          : "选齐汤底与 2 份配菜后上餐"
        : "准备开锅";
    };

    const ctrl = new RamenChefController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onServeClick = (): void => {
      if (!destroyed) ctrl.serveBowl();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const broth = KEY_TO_BROTH[e.code];
      if (broth) {
        e.preventDefault();
        ctrl.selectBroth(broth);
        return;
      }
      const topping = KEY_TO_TOPPING[e.code];
      if (topping) {
        e.preventDefault();
        ctrl.toggleTopping(topping);
        return;
      }
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        ctrl.serveBowl();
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
        skin = resolveRamenChefSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        serveBtn.removeEventListener("click", onServeClick);
        for (const item of brothButtons) {
          item.button.removeEventListener("click", item.handler);
        }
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
  DEFAULT_RAMEN_CHEF_SKIN,
  ramenChefEngineParamsSchema,
  engineParamsSchema,
  ramenChefManifest,
  resolveRamenChefSkin,
  type RamenChefEngineParams,
  type RamenChefSkinConfig,
} from "./manifest.js";
export {
  RAMEN_BROTHS,
  RAMEN_BROTH_MAP,
  RAMEN_COMBO_STEP,
  RAMEN_MAX_COMBO_BONUS,
  RAMEN_ORDERS,
  RAMEN_RUSH_BONUS,
  RAMEN_RUSH_WINDOW_MS,
  RAMEN_SERVE_BASE_POINTS,
  RAMEN_TOPPINGS,
  RAMEN_TOPPING_MAP,
  RamenChefController,
  type RamenBrothId,
  type RamenBrothMeta,
  type RamenOrderTemplate,
  type RamenSelectOutcome,
  type RamenServeOutcome,
  type RamenToppingId,
  type RamenToppingMeta,
} from "./controller.js";
