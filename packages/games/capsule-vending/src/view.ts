import { bindSkinCssVars } from "@h5-games/dom-kit";
import { VENDING_CHANNELS, type CapsuleVendingPhaseState } from "./controller.js";
import type { CapsuleVendingSkinConfig } from "./manifest.js";

export interface CapsuleVendingViewHandle {
  readonly root: HTMLDivElement;
  sync(state: CapsuleVendingPhaseState, skin: CapsuleVendingSkinConfig): void;
  destroy(): void;
}

const VIEW_STYLES = `
@keyframes cv2DropPulse {
  0%, 100% { opacity: 0.45; transform: scaleX(0.92); }
  50% { opacity: 1; transform: scaleX(1.06); }
}
@keyframes cv2BoxDrop {
  0% { transform: translate(-50%, -44px) scale(0.72) rotate(-14deg); opacity: 0; }
  55% { transform: translate(-50%, 6px) scale(1.08) rotate(8deg); opacity: 1; }
  78% { transform: translate(-50%, -5px) scale(0.97) rotate(-4deg); opacity: 1; }
  100% { transform: translate(-50%, 0px) scale(1) rotate(0deg); opacity: 1; }
}
@keyframes cv2MachineHum {
  0%, 100% { transform: translateY(0px); }
  25% { transform: translateY(-2px) rotate(-1deg); }
  75% { transform: translateY(1px) rotate(1deg); }
}
.cv2-chute-flash { animation: cv2DropPulse 0.42s ease-in-out infinite; }
.cv2-box-drop { animation: cv2BoxDrop 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.cv2-machine-active { animation: cv2MachineHum 0.26s ease-in-out infinite; }
`;

export function createCapsuleVendingView(
  container: HTMLElement,
  onTrigger: (index?: number) => void,
): CapsuleVendingViewHandle {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.style.cssText =
    "position:relative;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;user-select:none;";

  const styleEl = doc.createElement("style");
  styleEl.textContent = VIEW_STYLES;
  root.appendChild(styleEl);

  const stageRow = doc.createElement("div");
  stageRow.style.cssText =
    "position:relative;display:flex;align-items:center;justify-content:center;gap:12px;width:100%;max-width:348px;";
  root.appendChild(stageRow);

  const machineBtn = doc.createElement("button");
  machineBtn.type = "button";
  machineBtn.setAttribute("aria-label", "点击潮流盲盒贩卖机出货");
  machineBtn.style.cssText =
    "position:relative;display:flex;align-items:center;justify-content:center;width:178px;height:212px;border:none;background:transparent;cursor:pointer;padding:0;flex-shrink:0;";

  const neonGlow = doc.createElement("div");
  neonGlow.style.cssText =
    "position:absolute;inset:8px;border-radius:24px;filter:blur(18px);pointer-events:none;transition:transform 0.35s ease,opacity 0.35s ease;";
  machineBtn.appendChild(neonGlow);

  const propImg = doc.createElement("img");
  propImg.alt = "潮流盲盒贩卖机";
  propImg.draggable = false;
  propImg.style.cssText =
    "position:relative;z-index:2;width:172px;height:204px;object-fit:contain;filter:drop-shadow(0 10px 22px rgba(11,8,34,0.72));transition:transform 0.3s ease;";

  const fallbackBadge = doc.createElement("div");
  fallbackBadge.style.cssText =
    "position:relative;z-index:2;display:none;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:146px;height:186px;border-radius:18px;font-weight:900;font-size:15px;color:#ecfeff;border:2px solid #22d3ee;box-shadow:0 0 22px rgba(34,211,238,0.45);";
  fallbackBadge.textContent = "霓虹盲盒机";

  let imageBroken = false;
  propImg.onerror = () => {
    imageBroken = true;
    propImg.style.display = "none";
    fallbackBadge.style.display = "flex";
  };

  machineBtn.appendChild(propImg);
  machineBtn.appendChild(fallbackBadge);

  const chuteFlash = doc.createElement("div");
  chuteFlash.style.cssText =
    "position:absolute;z-index:3;bottom:18px;left:50%;transform:translateX(-50%);width:108px;height:14px;border-radius:999px;pointer-events:none;opacity:0;transition:opacity 0.25s ease;";
  machineBtn.appendChild(chuteFlash);

  const droppedBox = doc.createElement("div");
  droppedBox.textContent = "BOX";
  droppedBox.style.cssText =
    "position:absolute;z-index:4;bottom:10px;left:50%;transform:translate(-50%,0);padding:4px 12px;border-radius:8px;font-size:11px;font-weight:900;letter-spacing:0.1em;color:#0b0822;border:1.5px solid #ffffff;box-shadow:0 6px 18px rgba(34,211,238,0.65);pointer-events:none;opacity:0;";
  machineBtn.appendChild(droppedBox);

  const onMachineClick = (): void => {
    onTrigger();
  };
  machineBtn.addEventListener("click", onMachineClick);
  stageRow.appendChild(machineBtn);

  const keypadPanel = doc.createElement("div");
  keypadPanel.style.cssText =
    "display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:16px;background:rgba(11,8,34,0.74);border:1.5px solid rgba(34,211,238,0.48);box-shadow:0 10px 26px rgba(11,8,34,0.6),inset 0 0 14px rgba(236,72,153,0.18);width:142px;flex-shrink:0;";

  const keypadHeader = doc.createElement("div");
  keypadHeader.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;letter-spacing:0.06em;color:#a5f3fc;padding:0 2px;";
  const headerLabel = doc.createElement("span");
  headerLabel.textContent = "货道选号";
  const ledCode = doc.createElement("span");
  ledCode.textContent = "A1";
  ledCode.style.cssText =
    "padding:2px 6px;border-radius:6px;background:rgba(34,211,238,0.18);border:1px solid rgba(34,211,238,0.55);color:#22d3ee;font-family:monospace;font-size:11px;";
  keypadHeader.appendChild(headerLabel);
  keypadHeader.appendChild(ledCode);
  keypadPanel.appendChild(keypadHeader);

  const keypadGrid = doc.createElement("div");
  keypadGrid.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:6px;";
  const slotButtons: HTMLButtonElement[] = [];
  const slotHandlers: Array<{ readonly button: HTMLButtonElement; readonly handler: () => void }> = [];

  for (let i = 0; i < VENDING_CHANNELS.length; i += 1) {
    const code = VENDING_CHANNELS[i]!;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.textContent = code;
    btn.dataset["channel"] = code;
    btn.setAttribute("aria-label", `选择货道 ${code} 并出货`);
    btn.style.cssText =
      "height:34px;border-radius:9px;border:1.5px solid rgba(255,255,255,0.24);background:rgba(49,16,94,0.72);color:#f5f3ff;font-size:12px;font-weight:900;font-family:monospace;cursor:pointer;padding:0;transition:transform 0.14s ease,box-shadow 0.2s ease,border-color 0.2s ease,background 0.2s ease;";
    const handler = (): void => {
      onTrigger(i);
    };
    btn.addEventListener("click", handler);
    slotButtons.push(btn);
    slotHandlers.push({ button: btn, handler });
    keypadGrid.appendChild(btn);
  }
  keypadPanel.appendChild(keypadGrid);

  const chuteCaption = doc.createElement("div");
  chuteCaption.textContent = "点选货道即刻掉落盲盒";
  chuteCaption.style.cssText =
    "font-size:10px;font-weight:700;color:#f9a8d4;text-align:center;line-height:1.3;";
  keypadPanel.appendChild(chuteCaption);

  stageRow.appendChild(keypadPanel);

  const hint = doc.createElement("div");
  hint.textContent = "点选 A1–B3 霓虹货道 · 出货口掉落限定盲盒";
  hint.style.cssText =
    "padding:5px 14px;border-radius:999px;background:rgba(11,8,34,0.76);border:1px solid rgba(34,211,238,0.55);color:#cffafe;font-size:11px;font-weight:700;white-space:nowrap;";
  root.appendChild(hint);

  container.textContent = "";
  container.appendChild(root);

  let currentSrc = "";

  const sync = (state: CapsuleVendingPhaseState, skin: CapsuleVendingSkinConfig): void => {
    bindSkinCssVars(root, {
      themePrimary: skin.themePrimary,
      accentColor: skin.accentColor,
      themeBgTop: skin.themeBgTop,
      themeBgBottom: skin.themeBgBottom,
    });
    const activeSlot = state.selectedIndex % VENDING_CHANNELS.length;
    const channelCode = VENDING_CHANNELS[activeSlot] ?? "A1";

    neonGlow.style.background = `radial-gradient(circle, ${skin.accentColor}66 0%, ${skin.themePrimary}55 52%, rgba(0,0,0,0) 75%)`;
    fallbackBadge.style.background = `linear-gradient(160deg, ${skin.themeBgTop}, ${skin.themePrimary}aa)`;
    fallbackBadge.style.borderColor = skin.accentColor;
    keypadPanel.style.borderColor = `${skin.accentColor}80`;
    ledCode.textContent = channelCode;
    ledCode.style.color = skin.accentColor;
    ledCode.style.borderColor = `${skin.accentColor}99`;
    chuteFlash.style.background = `linear-gradient(90deg, transparent, ${skin.accentColor}, ${skin.themePrimary}, transparent)`;
    chuteFlash.style.boxShadow = `0 0 18px ${skin.accentColor}`;
    droppedBox.style.background = `linear-gradient(135deg, ${skin.accentColor}, ${skin.themePrimary})`;
    hint.style.borderColor = `${skin.accentColor}88`;

    if (skin.machineImage) {
      if (currentSrc !== skin.machineImage) {
        currentSrc = skin.machineImage;
        imageBroken = false;
        propImg.src = skin.machineImage;
      }
      if (!imageBroken) {
        propImg.style.display = "block";
        fallbackBadge.style.display = "none";
      }
    } else {
      currentSrc = "";
      propImg.style.display = "none";
      fallbackBadge.style.display = "flex";
    }

    for (let i = 0; i < slotButtons.length; i += 1) {
      const btn = slotButtons[i]!;
      const isSelected = i === activeSlot;
      if (isSelected) {
        btn.style.borderColor = skin.accentColor;
        btn.style.background = `linear-gradient(135deg, ${skin.themePrimary}, ${skin.accentColor})`;
        btn.style.color = "#0b0822";
        btn.style.boxShadow = `0 0 14px ${skin.accentColor}aa`;
        btn.style.transform = "scale(1.06)";
      } else {
        btn.style.borderColor = "rgba(255,255,255,0.22)";
        btn.style.background = "rgba(49,16,94,0.72)";
        btn.style.color = "#f5f3ff";
        btn.style.boxShadow = "none";
        btn.style.transform = "scale(1)";
      }
    }

    if (state.kind === "animating") {
      propImg.className = "cv2-machine-active";
      neonGlow.style.transform = "scale(1.18)";
      neonGlow.style.opacity = "1";
      chuteFlash.style.opacity = "1";
      chuteFlash.className = "cv2-chute-flash";
      droppedBox.textContent = `${channelCode} 掉盒`;
      droppedBox.className = "cv2-box-drop";
      droppedBox.style.opacity = "1";
      chuteCaption.textContent = `货道 ${channelCode} 正在出货...`;
      hint.textContent = `哐当！货道 ${channelCode} 限定盲盒掉落中`;
    } else if (state.kind === "revealed") {
      propImg.className = "";
      neonGlow.style.transform = "scale(1.12)";
      neonGlow.style.opacity = "0.95";
      chuteFlash.style.opacity = "0.9";
      chuteFlash.className = "";
      droppedBox.textContent = state.outcome.kind === "win" ? `${channelCode} 中奖!` : `${channelCode} 已出`;
      droppedBox.className = "";
      droppedBox.style.opacity = "1";
      chuteCaption.textContent =
        state.outcome.kind === "win" ? `货道 ${channelCode} 拆出惊喜!` : `货道 ${channelCode} 已完成`;
      hint.textContent =
        state.outcome.kind === "win"
          ? `恭喜！货道 ${channelCode} 惊喜盲盒已开启`
          : "盲盒已拆封 · 换个货道再试一次";
    } else if (state.kind === "requesting") {
      propImg.className = "";
      propImg.style.transform = "scale(0.97)";
      neonGlow.style.transform = "scale(1.06)";
      neonGlow.style.opacity = "0.85";
      chuteFlash.style.opacity = "0.5";
      chuteFlash.className = "";
      droppedBox.className = "";
      droppedBox.style.opacity = "0";
      chuteCaption.textContent = `货道 ${channelCode} 锁定中...`;
      hint.textContent = `正在启动货道 ${channelCode} 机械臂...`;
    } else {
      propImg.className = "";
      propImg.style.transform = "scale(1)";
      neonGlow.style.transform = "scale(1)";
      neonGlow.style.opacity = "0.72";
      chuteFlash.style.opacity = "0";
      chuteFlash.className = "";
      droppedBox.className = "";
      droppedBox.style.opacity = "0";
      chuteCaption.textContent = "点选货道即刻掉落盲盒";
      hint.textContent = "点选 A1–B3 霓虹货道 · 出货口掉落限定盲盒";
    }
  };

  return {
    root,
    sync,
    destroy(): void {
      machineBtn.removeEventListener("click", onMachineClick);
      propImg.onerror = null;
      for (const entry of slotHandlers) {
        entry.button.removeEventListener("click", entry.handler);
      }
      if (root.parentElement === container) container.removeChild(root);
    },
  };
}
