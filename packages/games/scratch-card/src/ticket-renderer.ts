import type { ScratchPhaseState, ScratchRect } from "./coverage.js";
import type { ScratchSkinConfig } from "./manifest.js";

export const LOGICAL_WIDTH = 750;
export const LOGICAL_HEIGHT = 520;
export const FOIL_CORNER_RADIUS = 18;
export const SCRATCH_BRUSH_RADIUS = 32;

export const CARD_FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

function parseHexRgb(hex: string): readonly [number, number, number] | null {
  const clean = hex.replace(/^#/, "");
  const full =
    clean.length === 3
      ? `${clean.charAt(0).repeat(2)}${clean.charAt(1).repeat(2)}${clean.charAt(2).repeat(2)}`
      : clean;
  if (full.length !== 6) {
    return null;
  }
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
    ? null
    : [r, g, b];
}

export function mixHexColor(hexA: string, hexB: string, ratio: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) {
    return hexA;
  }
  const t = Math.min(1, Math.max(0, ratio));
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function traceNotchedTicket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  notchY: number,
  notchR: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, notchY - notchR);
  ctx.arc(x + w, notchY, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, notchY + notchR);
  ctx.arc(x, notchY, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface RenderPrizeTicketParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly skin: ScratchSkinConfig;
  readonly state: ScratchPhaseState;
  readonly foilRect: ScratchRect;
  readonly revealThreshold: number;
}

export function clearLogicalCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

export function renderPrizeTicket(params: RenderPrizeTicketParams): void {
  const { ctx, skin, state, foilRect, revealThreshold } = params;
  clearLogicalCanvas(ctx);

  const cardX = 24;
  const cardY = 20;
  const cardW = LOGICAL_WIDTH - 48;
  const cardH = LOGICAL_HEIGHT - 40;
  const notchY = foilRect.y + foilRect.height / 2;

  // Lightweight offset shadow instead of CPU shadowBlur
  traceNotchedTicket(ctx, cardX, cardY + 8, cardW, cardH, 28, notchY, 18);
  ctx.fillStyle = "rgba(18, 4, 4, 0.24)";
  ctx.fill();

  traceNotchedTicket(ctx, cardX, cardY, cardW, cardH, 28, notchY, 18);
  const bodyGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  bodyGrad.addColorStop(0, mixHexColor(skin.themePrimary, skin.themeBgTop, 0.28));
  bodyGrad.addColorStop(0.55, skin.themePrimary);
  bodyGrad.addColorStop(1, mixHexColor(skin.themePrimary, skin.themeBgBottom, 0.45));
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  traceNotchedTicket(ctx, cardX, cardY, cardW, cardH, 28, notchY, 18);
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  traceRoundedRect(ctx, cardX + 14, cardY + 14, cardW - 28, cardH - 28, 20);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 232, 163, 0.45)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = skin.accentColor;
  ctx.font = `900 38px ${CARD_FONT_FAMILY}`;
  ctx.fillText("★ 幸运刮刮乐 ★", LOGICAL_WIDTH / 2, 76);

  ctx.fillStyle = "rgba(255, 248, 231, 0.92)";
  ctx.font = `600 22px ${CARD_FONT_FAMILY}`;
  ctx.fillText(getStatusLine(state), LOGICAL_WIDTH / 2, 126);

  drawPrizeWell(ctx, skin, state, foilRect, notchY);
  drawTicketFooter(ctx, skin, state, foilRect, revealThreshold);
}

function getStatusLine(state: ScratchPhaseState): string {
  switch (state.kind) {
    case "idle":
      return "轻触或滑动涂层 · 立即揭晓专属好礼";
    case "requesting":
      return "正在为您出票，请稍候...";
    case "scratching":
      return `手指来回涂抹刮开 · 已刮开 ${Math.min(100, Math.round(state.coverage * 100))}%`;
    case "revealed":
      return state.isWin ? "恭喜您刮出幸运大奖！" : "感谢参与，下次一定好运连连！";
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

function drawPrizeWell(
  ctx: CanvasRenderingContext2D,
  skin: ScratchSkinConfig,
  state: ScratchPhaseState,
  foilRect: ScratchRect,
  notchY: number,
): void {
  ctx.save();
  traceRoundedRect(ctx, foilRect.x, foilRect.y, foilRect.width, foilRect.height, FOIL_CORNER_RADIUS);
  const wellGrad = ctx.createRadialGradient(
    LOGICAL_WIDTH / 2, notchY, 24, LOGICAL_WIDTH / 2, notchY, foilRect.width * 0.65,
  );
  wellGrad.addColorStop(0, "#FFFDF7");
  wellGrad.addColorStop(1, "#FDECC8");
  ctx.fillStyle = wellGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  ctx.clip();
  traceRoundedRect(ctx, foilRect.x + 10, foilRect.y + 10, foilRect.width - 20, foilRect.height - 20, 12);
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = mixHexColor(skin.accentColor, "#B45309", 0.35);
  ctx.stroke();
  ctx.setLineDash([]);

  if (state.kind === "scratching" || state.kind === "revealed") {
    const centerX = foilRect.x + foilRect.width / 2;
    traceRoundedRect(ctx, centerX - 74, foilRect.y + 26, 148, 38, 19);
    ctx.fillStyle = state.isWin ? skin.themePrimary : "#92400E";
    ctx.fill();

    ctx.fillStyle = "#FFFDF5";
    ctx.font = `800 21px ${CARD_FONT_FAMILY}`;
    ctx.fillText(state.isWin ? "恭喜中奖" : "再接再厉", centerX, foilRect.y + 45);

    const chars = [...state.prizeTitle].length;
    const fontSize = chars <= 6 ? 50 : chars <= 10 ? 40 : 32;
    ctx.fillStyle = state.isWin ? "#991B1B" : "#78350F";
    ctx.font = `900 ${fontSize}px ${CARD_FONT_FAMILY}`;
    ctx.fillText(state.prizeTitle, centerX, notchY + 12, foilRect.width - 64);

    const subText =
      state.outcome.kind === "win"
        ? state.outcome.record.kind === "redeem_code"
          ? "兑换码已自动发放至「我的奖品」"
          : "请在弹窗中填写领奖信息"
        : state.outcome.message;
    ctx.fillStyle = "#92400E";
    ctx.font = `600 20px ${CARD_FONT_FAMILY}`;
    ctx.fillText(subText, centerX, foilRect.y + foilRect.height - 38, foilRect.width - 56);
  } else {
    ctx.fillStyle = "rgba(180, 83, 9, 0.28)";
    ctx.font = `800 32px ${CARD_FONT_FAMILY}`;
    ctx.fillText("✦ 幸运揭晓区 ✦", LOGICAL_WIDTH / 2, notchY);
  }
  ctx.restore();
}

function drawTicketFooter(
  ctx: CanvasRenderingContext2D,
  skin: ScratchSkinConfig,
  state: ScratchPhaseState,
  foilRect: ScratchRect,
  revealThreshold: number,
): void {
  const footerY = foilRect.y + foilRect.height + 34;
  if (state.kind === "scratching") {
    const barW = 280;
    const barH = 12;
    const barX = foilRect.x;
    const ratio = Math.min(1, state.coverage / Math.max(0.01, revealThreshold));
    traceRoundedRect(ctx, barX, footerY - barH / 2, barW, barH, 6);
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fill();
    if (ratio > 0) {
      traceRoundedRect(ctx, barX, footerY - barH / 2, Math.max(12, barW * ratio), barH, 6);
      ctx.fillStyle = skin.accentColor;
      ctx.fill();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#FEF3C7";
    ctx.font = `600 18px ${CARD_FONT_FAMILY}`;
    ctx.fillText(`揭晓进度 ${Math.round(ratio * 100)}%`, barX + barW + 16, footerY);
    ctx.textAlign = "center";
    return;
  }

  const footerText =
    state.kind === "idle"
      ? "NO. LUCKY-777 · 点击或滑动涂层开始抽奖"
      : state.kind === "requesting"
        ? "正在连接服务器权威奖池..."
        : "本轮已揭晓 · 点击卡片或下方按钮再刮一张";
  ctx.fillStyle = "rgba(254, 243, 199, 0.85)";
  ctx.font = `600 20px ${CARD_FONT_FAMILY}`;
  ctx.fillText(footerText, LOGICAL_WIDTH / 2, footerY);
}
