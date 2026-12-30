import type { PrizeConfig } from "@h5-games/contract";
import type { WheelPhaseState } from "./controller.js";
import type { WheelSkinConfig } from "./manifest.js";
import { TWO_PI } from "./math.js";

export const WHEEL_CENTER_X = 375;
export const WHEEL_CENTER_Y = 392;
export const WHEEL_OUTER_RADIUS = 322;
export const WHEEL_INNER_RADIUS = 278;
export const WHEEL_BUTTON_RADIUS = 88;

const BULB_COUNT = 24;

function mixHexColor(hexA: string, hexB: string, ratio: number): string {
  const parse = (hex: string): [number, number, number] | null => {
    const clean = hex.replace(/^#/, "");
    if (clean.length === 3) {
      const r = Number.parseInt(clean.charAt(0).repeat(2), 16);
      const g = Number.parseInt(clean.charAt(1).repeat(2), 16);
      const b = Number.parseInt(clean.charAt(2).repeat(2), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return null;
      }
      return [r, g, b];
    }
    if (clean.length === 6) {
      const r = Number.parseInt(clean.slice(0, 2), 16);
      const g = Number.parseInt(clean.slice(2, 4), 16);
      const b = Number.parseInt(clean.slice(4, 6), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        return null;
      }
      return [r, g, b];
    }
    return null;
  };

  const a = parse(hexA);
  const b = parse(hexB);
  if (!a || !b) {
    return hexA;
  }
  const t = Math.min(1, Math.max(0, ratio));
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function wrapPrizeName(name: string, maxCharsPerLine: number): readonly string[] {
  const chars = [...name.trim()];
  if (chars.length <= maxCharsPerLine) {
    return [chars.join("")];
  }
  const first = chars.slice(0, maxCharsPerLine).join("");
  const rest = chars.slice(maxCharsPerLine, maxCharsPerLine * 2).join("");
  const suffix = chars.length > maxCharsPerLine * 2 ? "…" : "";
  return [first, `${rest}${suffix}`];
}

function drawPrizeBadgeIcon(
  ctx: CanvasRenderingContext2D,
  prize: PrizeConfig,
  isLightSlice: boolean,
  accentColor: string,
  primaryColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, TWO_PI);
  ctx.fillStyle = isLightSlice ? mixHexColor(primaryColor, "#FFFFFF", 0.85) : "rgba(255,255,255,0.18)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isLightSlice ? primaryColor : accentColor;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = isLightSlice ? primaryColor : "#FFFBEB";

  if (prize.kind === "redeem_code") {
    ctx.fillText("券", 0, 1);
  } else if (prize.kind === "lead_capture") {
    ctx.fillText("礼", 0, 1);
  } else {
    ctx.fillText("福", 0, 1);
  }
  ctx.restore();
}

export interface WheelRenderCache {
  diskCanvas: HTMLCanvasElement | null;
  diskKey: string;
}

export function createWheelRenderCache(): WheelRenderCache {
  return {
    diskCanvas: null,
    diskKey: "",
  };
}

function getEffectiveDpr(ctx: CanvasRenderingContext2D): number {
  const win = ctx.canvas?.ownerDocument?.defaultView;
  const rawDpr =
    win && Number.isFinite(win.devicePixelRatio) ? win.devicePixelRatio : 1;
  return Math.min(2, Math.max(1, rawDpr));
}

function drawWheelDisk(
  ctx: CanvasRenderingContext2D,
  prizes: readonly PrizeConfig[],
  skin: WheelSkinConfig,
  centerX: number,
  centerY: number,
): void {
  const sectorCount = Math.max(1, prizes.length);
  const sectorSpan = TWO_PI / sectorCount;

  ctx.save();
  ctx.translate(centerX, centerY);

  const creamSlice = "#FFF8E7";
  const richSlice = skin.themePrimary;
  const warmAltSlice = mixHexColor(skin.accentColor, "#FFF8E7", 0.68);

  for (let i = 0; i < sectorCount; i += 1) {
    const prize = prizes[i];
    if (!prize) {
      continue;
    }
    const startAngle = -Math.PI / 2 + i * sectorSpan;
    const endAngle = startAngle + sectorSpan;
    const midAngle = startAngle + sectorSpan / 2;

    const isPrimarySlice = i % 2 === 0;
    const sliceFill = isPrimarySlice
      ? richSlice
      : sectorCount % 2 === 1 && i === sectorCount - 1
        ? warmAltSlice
        : creamSlice;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, WHEEL_INNER_RADIUS, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = sliceFill;
    ctx.fill();

    // Subtle sector divider line
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();

    // Sector content aligned radially outward
    ctx.save();
    ctx.rotate(midAngle + Math.PI / 2);

    const lines = wrapPrizeName(prize.name, sectorCount > 8 ? 4 : 5);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isPrimarySlice ? "#FFFBEB" : "#7F1D1D";
    ctx.font = `bold ${sectorCount > 8 ? 20 : 23}px "PingFang SC", "Microsoft YaHei", sans-serif`;

    const textBaseY = -WHEEL_INNER_RADIUS + 52;
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
      const line = lines[lineIdx];
      if (line !== undefined) {
        ctx.fillText(line, 0, textBaseY + lineIdx * 26);
      }
    }

    // Prize emblem badge
    ctx.translate(0, -WHEEL_INNER_RADIUS + 132);
    drawPrizeBadgeIcon(
      ctx,
      prize,
      !isPrimarySlice,
      skin.accentColor,
      skin.themePrimary,
    );
    ctx.restore();
  }

  // Inner metallic separator ring
  ctx.beginPath();
  ctx.arc(0, 0, WHEEL_INNER_RADIUS, 0, TWO_PI);
  ctx.lineWidth = 5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Subtle radial peg pins at sector boundaries
  for (let i = 0; i < sectorCount; i += 1) {
    const theta = -Math.PI / 2 + i * sectorSpan;
    const px = Math.cos(theta) * (WHEEL_INNER_RADIUS - 8);
    const py = Math.sin(theta) * (WHEEL_INNER_RADIUS - 8);
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, TWO_PI);
    ctx.fillStyle = "#FFFDF5";
    ctx.fill();
  }

  ctx.restore();
}

function getCachedWheelDisk(
  ctx: CanvasRenderingContext2D,
  cache: WheelRenderCache,
  prizes: readonly PrizeConfig[],
  skin: WheelSkinConfig,
): HTMLCanvasElement | null {
  const doc = ctx.canvas?.ownerDocument;
  if (!doc || typeof doc.createElement !== "function") {
    return null;
  }

  const dpr = getEffectiveDpr(ctx);
  const prizeSig = prizes.map((p) => `${p.prizeId}:${p.kind}:${p.name}`).join("|");
  const key = `${prizeSig}::${skin.themePrimary}::${skin.accentColor}::${dpr}`;
  if (cache.diskCanvas && cache.diskKey === key) {
    return cache.diskCanvas;
  }

  const logicalSize = (WHEEL_INNER_RADIUS + 6) * 2;
  const backingSize = Math.ceil(logicalSize * dpr);
  const offscreen = cache.diskCanvas ?? doc.createElement("canvas");
  if (offscreen.width !== backingSize || offscreen.height !== backingSize) {
    offscreen.width = backingSize;
    offscreen.height = backingSize;
  }
  const offscreenCtx = offscreen.getContext("2d");
  if (!offscreenCtx) {
    return null;
  }
  offscreenCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  offscreenCtx.clearRect(0, 0, logicalSize, logicalSize);
  drawWheelDisk(offscreenCtx, prizes, skin, logicalSize / 2, logicalSize / 2);

  cache.diskCanvas = offscreen;
  cache.diskKey = key;
  return offscreen;
}

export interface RenderWheelParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly prizes: readonly PrizeConfig[];
  readonly state: WheelPhaseState;
  readonly skin: WheelSkinConfig;
  readonly bulbClockSec: number;
  readonly buttonPressed: boolean;
  readonly cache?: WheelRenderCache;
}

export function renderWheelCanvas(params: RenderWheelParams): void {
  const { ctx, prizes, state, skin, bulbClockSec, buttonPressed, cache } = params;
  const sectorCount = Math.max(1, prizes.length);

  ctx.clearRect(0, 0, 750, 750);

  // Soft festive radial halo behind wheel
  const halo = ctx.createRadialGradient(
    WHEEL_CENTER_X,
    WHEEL_CENTER_Y,
    WHEEL_INNER_RADIUS * 0.6,
    WHEEL_CENTER_X,
    WHEEL_CENTER_Y,
    WHEEL_OUTER_RADIUS + 46,
  );
  halo.addColorStop(0, "rgba(255, 209, 102, 0.32)");
  halo.addColorStop(0.7, "rgba(255, 209, 102, 0.08)");
  halo.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(WHEEL_CENTER_X, WHEEL_CENTER_Y, WHEEL_OUTER_RADIUS + 46, 0, TWO_PI);
  ctx.fill();

  // Outer drop shadow (lightweight offset circle instead of CPU shadowBlur) & rim base
  ctx.beginPath();
  ctx.arc(WHEEL_CENTER_X, WHEEL_CENTER_Y + 10, WHEEL_OUTER_RADIUS + 4, 0, TWO_PI);
  ctx.fillStyle = "rgba(28, 7, 7, 0.24)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(WHEEL_CENTER_X, WHEEL_CENTER_Y, WHEEL_OUTER_RADIUS, 0, TWO_PI);
  const rimGradient = ctx.createLinearGradient(
    WHEEL_CENTER_X - WHEEL_OUTER_RADIUS,
    WHEEL_CENTER_Y - WHEEL_OUTER_RADIUS,
    WHEEL_CENTER_X + WHEEL_OUTER_RADIUS,
    WHEEL_CENTER_Y + WHEEL_OUTER_RADIUS,
  );
  rimGradient.addColorStop(0, mixHexColor(skin.rimColor, "#FFFFFF", 0.16));
  rimGradient.addColorStop(0.5, skin.rimColor);
  rimGradient.addColorStop(1, mixHexColor(skin.rimColor, "#000000", 0.35));
  ctx.fillStyle = rimGradient;
  ctx.fill();

  // Outer gold bevel ring
  ctx.beginPath();
  ctx.arc(WHEEL_CENTER_X, WHEEL_CENTER_Y, WHEEL_OUTER_RADIUS - 3, 0, TWO_PI);
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Chasing marquee bulbs around the outer ring (halo circle instead of shadowBlur)
  const bulbRadiusOrbit = (WHEEL_OUTER_RADIUS + WHEEL_INNER_RADIUS) / 2;
  const chaseSpeed = state.kind === "spinning" ? 11 : 2.5;
  const activePhase = Math.floor(bulbClockSec * chaseSpeed);

  for (let i = 0; i < BULB_COUNT; i += 1) {
    const theta = -Math.PI / 2 + (i * TWO_PI) / BULB_COUNT;
    const bx = WHEEL_CENTER_X + Math.cos(theta) * bulbRadiusOrbit;
    const by = WHEEL_CENTER_Y + Math.sin(theta) * bulbRadiusOrbit;
    const isLit = (i + activePhase) % 2 === 0;

    if (isLit) {
      ctx.beginPath();
      ctx.arc(bx, by, 13, 0, TWO_PI);
      ctx.fillStyle = "rgba(255, 224, 130, 0.35)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(bx, by, isLit ? 8.5 : 6.5, 0, TWO_PI);
    ctx.fillStyle = isLit ? "#FFFDF5" : mixHexColor(skin.accentColor, "#8C5A00", 0.55);
    ctx.fill();
  }

  // Rotating wheel disk (offscreen cached when DOM canvas is available)
  ctx.save();
  ctx.translate(WHEEL_CENTER_X, WHEEL_CENTER_Y);
  ctx.rotate(state.angleRad);

  const cachedDisk = cache ? getCachedWheelDisk(ctx, cache, prizes, skin) : null;
  if (cachedDisk) {
    const logicalSize = (WHEEL_INNER_RADIUS + 6) * 2;
    ctx.drawImage(
      cachedDisk,
      -logicalSize / 2,
      -logicalSize / 2,
      logicalSize,
      logicalSize,
    );
  } else {
    drawWheelDisk(ctx, prizes, skin, 0, 0);
  }

  ctx.restore();

  // Top 12 o'clock pointer needle with subtle kinetic wiggle while spinning
  const wiggle =
    state.kind === "spinning"
      ? Math.sin(state.angleRad * sectorCount) *
        Math.min(0.18, Math.abs(state.angularVelocityRadPerSec) * 0.014)
      : 0;

  ctx.save();
  ctx.translate(WHEEL_CENTER_X, WHEEL_CENTER_Y - WHEEL_OUTER_RADIUS + 12);
  ctx.rotate(wiggle);

  // Subtle offset shadow for pointer
  ctx.beginPath();
  ctx.moveTo(0, 90);
  ctx.lineTo(-27, 22);
  ctx.quadraticCurveTo(0, -2, 27, 22);
  ctx.closePath();
  ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
  ctx.fill();

  // Pointer triangle pointing down onto the winning sector
  ctx.beginPath();
  ctx.moveTo(0, 84);
  ctx.lineTo(-27, 16);
  ctx.quadraticCurveTo(0, -8, 27, 16);
  ctx.closePath();

  const pointerGrad = ctx.createLinearGradient(-24, 0, 24, 84);
  pointerGrad.addColorStop(0, mixHexColor(skin.pointerColor, "#FFFFFF", 0.25));
  pointerGrad.addColorStop(1, skin.pointerColor);
  ctx.fillStyle = pointerGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FFF8DC";
  ctx.stroke();

  // Rivet dot
  ctx.beginPath();
  ctx.arc(0, 18, 9, 0, TWO_PI);
  ctx.fillStyle = "#FFF8DC";
  ctx.fill();
  ctx.restore();

  // Center embossed spin button
  const btnScale = buttonPressed ? 0.94 : 1;
  ctx.save();
  ctx.translate(WHEEL_CENTER_X, WHEEL_CENTER_Y);
  ctx.scale(btnScale, btnScale);

  // Subtle offset shadow for center button
  ctx.beginPath();
  ctx.arc(0, 7, WHEEL_BUTTON_RADIUS + 12, 0, TWO_PI);
  ctx.fillStyle = "rgba(40, 8, 8, 0.28)";
  ctx.fill();

  // Outer gold ring of center button
  ctx.beginPath();
  ctx.arc(0, 0, WHEEL_BUTTON_RADIUS + 10, 0, TWO_PI);
  const outerBtnGrad = ctx.createLinearGradient(0, -96, 0, 96);
  outerBtnGrad.addColorStop(0, "#FFF3B0");
  outerBtnGrad.addColorStop(0.5, skin.accentColor);
  outerBtnGrad.addColorStop(1, "#C98A1A");
  ctx.fillStyle = outerBtnGrad;
  ctx.fill();

  // Inner button face
  ctx.beginPath();
  ctx.arc(0, 0, WHEEL_BUTTON_RADIUS - 3, 0, TWO_PI);
  const innerBtnGrad = ctx.createRadialGradient(-16, -24, 12, 0, 0, WHEEL_BUTTON_RADIUS);
  const baseBtnColor =
    state.kind === "idle"
      ? skin.themePrimary
      : mixHexColor(skin.themePrimary, "#333333", 0.28);
  innerBtnGrad.addColorStop(0, mixHexColor(baseBtnColor, "#FFFFFF", 0.25));
  innerBtnGrad.addColorStop(1, mixHexColor(baseBtnColor, "#000000", 0.2));
  ctx.fillStyle = innerBtnGrad;
  ctx.fill();

  // Subtle top gloss highlight
  ctx.beginPath();
  ctx.ellipse(0, -34, 48, 22, 0, 0, TWO_PI);
  ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
  ctx.fill();

  // Button text
  const label =
    state.kind === "idle"
      ? skin.centerButtonText
      : state.kind === "awaiting_draw"
        ? "抽奖中"
        : "好运来";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFDF5";

  const labelChars = [...label];
  if (labelChars.length === 4) {
    ctx.font = '900 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(labelChars.slice(0, 2).join(""), 0, -18);
    ctx.fillText(labelChars.slice(2, 4).join(""), 0, 20);
  } else {
    ctx.font = `900 ${labelChars.length > 4 ? 22 : 28}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(label, 0, 2);
  }

  ctx.restore();
}
