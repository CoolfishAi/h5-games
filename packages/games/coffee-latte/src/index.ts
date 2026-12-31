import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { bindSkinCssVars } from "@h5-games/dom-kit";
import {
  CoffeeLatteController,
  GOLDEN_ZONE_MAX,
  GOLDEN_ZONE_MIN,
} from "./controller.js";
import {
  coffeeLatteManifest,
  resolveCoffeeLatteSkin,
  type CoffeeLatteSkinConfig,
} from "./manifest.js";

export const coffeeLatteModule: GameModule = {
  manifest: coffeeLatteManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    let skin: CoffeeLatteSkinConfig = resolveCoffeeLatteSkin(context.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;box-sizing:border-box;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;user-select:none;-webkit-user-select:none;font-family:system-ui,-apple-system,sans-serif;";

    // Top order card
    const headerCard = doc.createElement("div");
    headerCard.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:16px;background:rgba(24,11,4,0.78);border:1.5px solid rgba(253,230,138,0.4);color:#FFFBEB;";

    const orderInfo = doc.createElement("div");
    orderInfo.style.cssText = "display:flex;flex-direction:column;gap:2px;";
    const orderName = doc.createElement("strong");
    orderName.style.cssText = "font-size:15px;font-weight:900;letter-spacing:0.2px;";
    const cupsBadge = doc.createElement("span");
    cupsBadge.style.cssText = "font-size:11px;color:rgba(254,243,199,0.82);";
    orderInfo.append(orderName, cupsBadge);

    const stepBadges = doc.createElement("div");
    stepBadges.style.cssText = "display:flex;gap:5px;align-items:center;";
    const stepA = doc.createElement("span");
    const stepB = doc.createElement("span");
    stepA.textContent = "1.控奶";
    stepB.textContent = "2.拉花";
    stepBadges.append(stepA, stepB);
    headerCard.append(orderInfo, stepBadges);

    // Center latte cup stage
    const cupStage = doc.createElement("div");
    cupStage.style.cssText =
      "position:relative;flex:1;min-height:210px;display:flex;align-items:center;justify-content:center;";

    const cupShell = doc.createElement("div");
    cupShell.style.cssText =
      "position:relative;width:214px;height:214px;border-radius:999px;display:flex;align-items:center;justify-content:center;box-shadow:0 16px 36px rgba(0,0,0,0.45);transition:border-color 0.2s,box-shadow 0.2s;";

    const cupArtwork = doc.createElement("img");
    cupArtwork.alt = "";
    cupArtwork.draggable = false;
    cupArtwork.style.cssText =
      "position:absolute;inset:-14px;width:242px;height:242px;object-fit:contain;pointer-events:none;opacity:0.92;filter:drop-shadow(0 8px 16px rgba(0,0,0,0.4));";
    cupArtwork.addEventListener("error", () => {
      cupArtwork.style.display = "none";
    });
    cupArtwork.addEventListener("load", () => {
      if (skin.cupImage) cupArtwork.style.display = "block";
    });

    const cremaSurface = doc.createElement("div");
    cremaSurface.style.cssText =
      "position:relative;width:176px;height:176px;border-radius:999px;background:radial-gradient(circle at 38% 35%, #D97706 0%, #92400E 48%, #451A03 100%);border:6px solid #FFFBEB;box-shadow:inset 0 8px 18px rgba(0,0,0,0.45);overflow:hidden;";

    // Subtle milk foam swirl ring inside cup
    const swirlGuide = doc.createElement("div");
    swirlGuide.style.cssText =
      "position:absolute;inset:18px;border-radius:999px;border:2px dashed rgba(253,230,138,0.45);pointer-events:none;transition:opacity 0.2s;";

    const frothHint = doc.createElement("div");
    frothHint.style.cssText =
      "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#FEF3C7;font-size:13px;font-weight:800;text-align:center;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,0.65);";

    const pearlButtons: HTMLButtonElement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-pearl-index", String(i));
      btn.style.cssText =
        "position:absolute;width:44px;height:44px;margin-left:-22px;margin-top:-22px;border-radius:999px;border:3px solid #FFFBEB;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;transition:transform 0.14s,background 0.14s,box-shadow 0.14s;";
      btn.addEventListener("click", () => {
        if (!destroyed) ctrl.tapPearl(i);
      });
      pearlButtons.push(btn);
      cremaSurface.appendChild(btn);
    }

    cremaSurface.append(swirlGuide, frothHint);
    cupShell.append(cupArtwork, cremaSurface);
    cupStage.appendChild(cupShell);

    // Status line
    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "text-align:center;font-size:12px;font-weight:800;padding:6px 10px;border-radius:12px;background:rgba(24,11,4,0.74);border:1px solid rgba(255,255,255,0.16);color:#FEF3C7;";

    // Bottom milk gauge + pour button
    const controlsWrap = doc.createElement("div");
    controlsWrap.style.cssText =
      "display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:18px;background:rgba(24,11,4,0.8);border:1.5px solid rgba(253,230,138,0.34);";

    const gaugeLabelRow = doc.createElement("div");
    gaugeLabelRow.style.cssText =
      "display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:#FEF3C7;";
    const gaugeTitle = doc.createElement("span");
    gaugeTitle.textContent = `蒸汽奶泡刻度 · 黄金区 ${GOLDEN_ZONE_MIN}%–${GOLDEN_ZONE_MAX}%`;
    const gaugePctText = doc.createElement("strong");
    gaugePctText.style.cssText = "font-size:13px;font-weight:900;";
    gaugeLabelRow.append(gaugeTitle, gaugePctText);

    const gaugeTrack = doc.createElement("div");
    gaugeTrack.style.cssText =
      "position:relative;width:100%;height:20px;border-radius:999px;background:rgba(255,255,255,0.14);overflow:hidden;border:1px solid rgba(255,255,255,0.22);";

    const goldenZone = doc.createElement("div");
    goldenZone.style.cssText = `position:absolute;top:0;bottom:0;left:${GOLDEN_ZONE_MIN}%;width:${GOLDEN_ZONE_MAX - GOLDEN_ZONE_MIN}%;background:rgba(250,204,21,0.38);border-left:2px solid #FDE68A;border-right:2px solid #FDE68A;pointer-events:none;`;

    const gaugeFill = doc.createElement("div");
    gaugeFill.style.cssText =
      "position:absolute;top:0;bottom:0;left:0;width:18%;border-radius:999px;pointer-events:none;";

    const gaugeNeedle = doc.createElement("div");
    gaugeNeedle.style.cssText =
      "position:absolute;top:-1px;bottom:-1px;width:5px;margin-left:-2.5px;border-radius:999px;background:#FFFBEB;box-shadow:0 0 8px #FDE68A;pointer-events:none;";

    gaugeTrack.append(goldenZone, gaugeFill, gaugeNeedle);

    const pourBtn = doc.createElement("button");
    pourBtn.type = "button";
    pourBtn.setAttribute("data-action", "pour-milk");
    pourBtn.style.cssText =
      "width:100%;height:46px;border:none;border-radius:999px;font-size:15px;font-weight:900;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,0.36);transition:transform 0.1s,opacity 0.15s;";

    controlsWrap.append(gaugeLabelRow, gaugeTrack, pourBtn);
    root.append(headerCard, cupStage, statusBar, controlsWrap);

    const applySkinToDom = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      headerCard.style.borderColor = skin.accentColor;
      controlsWrap.style.borderColor = skin.accentColor;
      cupShell.style.border = `3px solid ${skin.accentColor}`;
      cupShell.style.background = `radial-gradient(circle, ${skin.themeBgTop} 0%, ${skin.themeBgBottom} 100%)`;
      gaugePctText.style.color = skin.accentColor;
      gaugeFill.style.background = `linear-gradient(90deg, ${skin.themePrimary}, ${skin.accentColor})`;
      pourBtn.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
      pourBtn.style.color = skin.themeBgBottom;

      if (skin.cupImage) {
        cupArtwork.src = skin.cupImage;
        cupArtwork.style.display = "block";
      } else {
        cupArtwork.removeAttribute("src");
        cupArtwork.style.display = "none";
      }
    };

    const syncView = (): void => {
      if (destroyed) return;
      const pattern = ctrl.currentPattern;
      orderName.textContent = `当前订单：${pattern.name}`;
      cupsBadge.textContent = `已出品 ${ctrl.cupsServed} 杯 · 连击 ${ctrl.combo}`;

      const badgeStyle = (active: boolean): string =>
        `padding:3px 8px;border-radius:999px;font-size:11px;font-weight:800;background:${active ? skin.accentColor : "rgba(255,255,255,0.12)"};color:${active ? skin.themeBgBottom : "#FEF3C7"};`;
      stepA.style.cssText = badgeStyle(ctrl.step === "froth");
      stepB.style.cssText = badgeStyle(ctrl.step === "art");

      const pct = Math.max(0, Math.min(100, ctrl.gauge));
      const inZone = pct >= GOLDEN_ZONE_MIN && pct <= GOLDEN_ZONE_MAX;
      gaugeFill.style.width = `${pct.toFixed(1)}%`;
      gaugeNeedle.style.left = `${pct.toFixed(1)}%`;
      gaugePctText.textContent = `${Math.round(pct)}%${inZone ? " 黄金!" : ""}`;

      statusBar.textContent = ctrl.statusText;
      statusBar.style.borderColor =
        ctrl.statusTone === "good"
          ? skin.accentColor
          : ctrl.statusTone === "bad"
            ? "#FB7185"
            : "rgba(255,255,255,0.16)";
      statusBar.style.color =
        ctrl.statusTone === "bad" ? "#FECDD3" : "#FEF3C7";

      const isArt = ctrl.step === "art";
      swirlGuide.style.opacity = isArt ? "0.95" : "0.28";
      frothHint.style.display = isArt ? "none" : "flex";
      frothHint.textContent = ctrl.pouring ? "释放锁定黄金奶泡!" : "等待注入黄金奶泡";

      pattern.pearls.forEach((pt, idx) => {
        const btn = pearlButtons[idx];
        if (!btn) return;
        const lit = ctrl.litPearls[idx] === true;
        btn.style.display = isArt ? "flex" : "none";
        btn.style.left = `${pt.xPct}%`;
        btn.style.top = `${pt.yPct}%`;
        btn.disabled = !isArt || lit || ctrl.phase !== "playing";
        btn.textContent = lit ? "✓" : String(idx + 1);
        btn.style.background = lit
          ? "#FFFBEB"
          : `radial-gradient(circle, ${skin.accentColor} 0%, ${skin.themePrimary} 100%)`;
        btn.style.color = lit ? skin.themePrimary : skin.themeBgBottom;
        btn.style.transform = lit ? "scale(0.92)" : "scale(1.06)";
        btn.style.boxShadow = lit
          ? "0 0 12px rgba(255,251,235,0.85)"
          : `0 0 16px ${skin.accentColor}`;
      });

      const canPour = ctrl.phase === "playing" && ctrl.step === "froth";
      pourBtn.disabled = !canPour;
      pourBtn.style.opacity = canPour ? "1" : "0.52";
      pourBtn.style.transform = ctrl.pouring ? "scale(0.97)" : "scale(1)";
      pourBtn.textContent = !canPour
        ? isArt
          ? "请点击杯面 3 颗拉花光点"
          : "准备冲调"
        : ctrl.pouring
          ? "松开锁定奶泡！"
          : "注入奶泡（按住 / 轻点停在黄金区）";
    };

    const ctrl = new CoffeeLatteController(
      context.snapshot.rules.gameDurationSec ?? 35,
      (event) => {
        if (!destroyed) context.emit(event);
      },
      syncView,
    );

    const onPourPointerDown = (e: PointerEvent): void => {
      if (destroyed) return;
      e.preventDefault();
      ctrl.startPour();
    };
    const onPourPointerUp = (): void => {
      if (destroyed) return;
      ctrl.releasePour();
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || ctrl.phase !== "playing") return;
      const target = e.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (e.code === "Space" && !e.repeat && ctrl.step === "froth") {
        e.preventDefault();
        ctrl.startPour();
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (destroyed) return;
      if (e.code === "Space" && ctrl.pouring) {
        e.preventDefault();
        ctrl.releasePour();
      }
    };

    pourBtn.addEventListener("pointerdown", onPourPointerDown);
    pourBtn.addEventListener("pointerup", onPourPointerUp);
    pourBtn.addEventListener("pointercancel", onPourPointerUp);
    win?.addEventListener("pointerup", onPourPointerUp);
    win?.addEventListener("keydown", onKeyDown);
    win?.addEventListener("keyup", onKeyUp);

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
        skin = resolveCoffeeLatteSkin(nextSkin);
        applySkinToDom();
        syncView();
      },
      dispatch(_command: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        pourBtn.removeEventListener("pointerdown", onPourPointerDown);
        pourBtn.removeEventListener("pointerup", onPourPointerUp);
        pourBtn.removeEventListener("pointercancel", onPourPointerUp);
        win?.removeEventListener("pointerup", onPourPointerUp);
        win?.removeEventListener("keydown", onKeyDown);
        win?.removeEventListener("keyup", onKeyUp);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_COFFEE_LATTE_SKIN,
  coffeeLatteEngineParamsSchema,
  engineParamsSchema,
  coffeeLatteManifest,
  resolveCoffeeLatteSkin,
  type CoffeeLatteEngineParams,
  type CoffeeLatteSkinConfig,
} from "./manifest.js";
export {
  CoffeeLatteController,
  GOLDEN_ZONE_MAX,
  GOLDEN_ZONE_MIN,
  LATTE_ART_PATTERNS,
  type CoffeeLatteStep,
  type LatteArtPattern,
  type LatteArtPatternId,
  type LattePearlPoint,
} from "./controller.js";
