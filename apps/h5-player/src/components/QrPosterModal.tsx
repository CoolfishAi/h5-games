import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, Download, Sparkles, X } from "lucide-react";
import type { ActivityId } from "@h5-games/contract";
import { encodeQrMatrix } from "./qr-matrix.js";

export const QR_POSTER_WIDTH = 1080;
export const QR_POSTER_HEIGHT = 1920;

export interface QrPosterModalProps {
  readonly open: boolean;
  readonly activityId: ActivityId;
  readonly title: string;
  readonly subtitle?: string;
  readonly coverUrl: string;
  readonly shareUrl: string;
  readonly onClose: () => void;
}

export interface DrawQrPosterOptions {
  readonly activityId: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly shareUrl: string;
  readonly coverImage?: HTMLImageElement | null;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return [];
  }
  const lines: string[] = [];
  let current = "";
  for (const ch of Array.from(trimmed)) {
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      lines.push(current);
      if (lines.length >= maxLines) {
        const lastIndex = lines.length - 1;
        const lastLine = lines[lastIndex] ?? "";
        lines[lastIndex] =
          lastLine.length > 1 ? `${lastLine.slice(0, -1)}…` : `${lastLine}…`;
        return lines;
      }
      current = ch;
    } else {
      current = next;
    }
  }
  if (current.length > 0 && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function drawQrPosterCanvas(
  ctx: CanvasRenderingContext2D,
  options: DrawQrPosterOptions,
): { readonly qrOverflow: boolean } {
  const W = QR_POSTER_WIDTH;
  const H = QR_POSTER_HEIGHT;

  // 1. Coral-to-indigo branded poster background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, "#FF4D79");
  bgGrad.addColorStop(0.45, "#6366F1");
  bgGrad.addColorStop(1, "#1E1B4B");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Decorative ambient highlights
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#FDE68A";
  ctx.beginPath();
  ctx.arc(140, 180, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#38BDF8";
  ctx.beginPath();
  ctx.arc(980, 1120, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle framed border inset
  ctx.save();
  drawRoundedRectPath(ctx, 36, 36, W - 72, H - 72, 48);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 2. Top brand header pill
  ctx.save();
  drawRoundedRectPath(ctx, 290, 74, 500, 62, 31);
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 28px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("酷鱼互动 · H5 营销活动海报", W / 2, 106);
  ctx.restore();

  // 3. Rounded cover image frame (with fallback gradient)
  const coverX = 96;
  const coverY = 172;
  const coverW = W - 192;
  const coverH = 740;
  ctx.save();
  drawRoundedRectPath(ctx, coverX, coverY, coverW, coverH, 40);
  ctx.clip();
  const img = options.coverImage;
  if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = coverW / coverH;
    let drawW = coverW;
    let drawH = coverH;
    let drawX = coverX;
    let drawY = coverY;
    if (imgRatio > boxRatio) {
      drawW = coverH * imgRatio;
      drawX = coverX - (drawW - coverW) / 2;
    } else {
      drawH = coverW / imgRatio;
      drawY = coverY - (drawH - coverH) / 2;
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(
      coverX,
      coverY,
      coverX + coverW,
      coverY + coverH,
    );
    fallbackGrad.addColorStop(0, "#F43F5E");
    fallbackGrad.addColorStop(0.55, "#F97316");
    fallbackGrad.addColorStop(1, "#4F46E5");
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(coverX, coverY, coverW, coverH);
  }
  const bottomScrim = ctx.createLinearGradient(
    0,
    coverY + coverH - 200,
    0,
    coverY + coverH,
  );
  bottomScrim.addColorStop(0, "rgba(15, 23, 42, 0)");
  bottomScrim.addColorStop(1, "rgba(15, 23, 42, 0.58)");
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(coverX, coverY + coverH - 200, coverW, 200);
  ctx.restore();

  // Cover frame border
  ctx.save();
  drawRoundedRectPath(ctx, coverX, coverY, coverW, coverH, 40);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 4. Promotional badge pill
  ctx.save();
  drawRoundedRectPath(ctx, 210, 882, 660, 74, 37);
  const badgeGrad = ctx.createLinearGradient(210, 882, 870, 956);
  badgeGrad.addColorStop(0, "#FDE047");
  badgeGrad.addColorStop(1, "#F59E0B");
  ctx.fillStyle = badgeGrad;
  ctx.fill();
  ctx.fillStyle = "#1F1205";
  ctx.font = '800 32px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("微信扫码 · 0 元参与赢好礼", W / 2, 920);
  ctx.restore();

  // 5. Title & Subtitle
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '900 54px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  const titleLines = wrapTextLines(ctx, options.title, W - 160, 2);
  let textY = 992;
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, textY);
    textY += 72;
  }

  if (options.subtitle && options.subtitle.trim().length > 0) {
    ctx.fillStyle = "rgba(241, 245, 249, 0.9)";
    ctx.font = '500 30px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
    const subLines = wrapTextLines(ctx, options.subtitle, W - 180, 2);
    textY += 6;
    for (const line of subLines) {
      ctx.fillText(line, W / 2, textY);
      textY += 44;
    }
  }
  ctx.restore();

  // 6. Crisp white QR card with real ISO/IEC 18004 QR code
  const cardX = 96;
  const cardY = 1268;
  const cardW = W - 192;
  const cardH = 486;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Draw scannable QR matrix inside left side of white card
  const qrBoxSize = 368;
  const qrX = cardX + 54;
  const qrY = cardY + Math.floor((cardH - qrBoxSize) / 2);
  let qrOverflow = false;
  try {
    const qr = encodeQrMatrix(options.shareUrl);
    const quiet = 4;
    const totalModules = qr.size + quiet * 2;
    const modulePx = Math.floor(qrBoxSize / totalModules);
    const renderedSize = modulePx * totalModules;
    const offsetX = qrX + Math.floor((qrBoxSize - renderedSize) / 2);
    const offsetY = qrY + Math.floor((qrBoxSize - renderedSize) / 2);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
    ctx.fillStyle = "#111827";
    for (let r = 0; r < qr.size; r += 1) {
      for (let c = 0; c < qr.size; c += 1) {
        if (qr.modules[r * qr.size + c] === true) {
          ctx.fillRect(
            offsetX + (c + quiet) * modulePx,
            offsetY + (r + quiet) * modulePx,
            modulePx,
            modulePx,
          );
        }
      }
    }
  } catch {
    qrOverflow = true;
    ctx.save();
    drawRoundedRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 20);
    ctx.fillStyle = "#FEF2F2";
    ctx.fill();
    ctx.strokeStyle = "#FCA5A5";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#B91C1C";
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("链接过长", qrX + qrBoxSize / 2, qrY + qrBoxSize / 2 - 26);
    ctx.fillText("请缩短活动 ID", qrX + qrBoxSize / 2, qrY + qrBoxSize / 2 + 26);
    ctx.restore();
  }

  // Right callout inside white QR card
  const infoX = qrX + qrBoxSize + 44;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#111827";
  ctx.font = '800 38px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.fillText("长按识别或微信扫码", infoX, cardY + 96);

  ctx.fillStyle = "#4B5563";
  ctx.font = '500 28px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.fillText("立即进入互动赢好礼", infoX, cardY + 162);
  ctx.fillText("轻量 H5 · 无需下载即点即玩", infoX, cardY + 210);

  // Activity ID badge
  drawRoundedRectPath(ctx, infoX, cardY + 286, 360, 56, 14);
  ctx.fillStyle = "#EFF6FF";
  ctx.fill();
  ctx.fillStyle = "#2563EB";
  ctx.font = '700 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(`ID: ${options.activityId}`, infoX + 20, cardY + 314, 320);
  ctx.restore();

  // 7. Footer stamp
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = '600 24px "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `CoolfishAI 酷鱼互动 · ${options.activityId}`,
    W / 2,
    H - 96,
  );
  ctx.restore();

  return { qrOverflow };
}

export function QrPosterModal(props: QrPosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const qrWarning = useMemo(() => {
    try {
      encodeQrMatrix(props.shareUrl);
      return null;
    } catch {
      return "分享链接超过二维码容量上限（134 字节），无法生成可扫描二维码，请缩短活动 ID 后重试。";
    }
  }, [props.shareUrl]);

  useEffect(() => {
    if (!props.open || typeof window === "undefined") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        props.onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props.open, props.onClose]);

  useEffect(() => {
    if (!props.open) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) {
      return;
    }

    const baseOpts: DrawQrPosterOptions = {
      activityId: props.activityId,
      title: props.title,
      subtitle: props.subtitle,
      shareUrl: props.shareUrl,
    };

    // Draw immediately with fallback gradient so preview is crisp right away
    drawQrPosterCanvas(ctx, { ...baseOpts, coverImage: null });

    if (typeof Image === "undefined" || !props.coverUrl) {
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled && ctx) {
        drawQrPosterCanvas(ctx, { ...baseOpts, coverImage: img });
      }
    };
    img.onerror = () => {
      // Keep fallback gradient poster rendered above
    };
    img.src = props.coverUrl;
    return () => {
      cancelled = true;
    };
  }, [
    props.open,
    props.activityId,
    props.title,
    props.subtitle,
    props.coverUrl,
    props.shareUrl,
  ]);

  if (!props.open) {
    return null;
  }

  const handleDownloadPng = (): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const anchor = document.createElement("a");
      anchor.href = dataUrl;
      anchor.download = `${props.activityId}-poster.png`;
      anchor.click();
      setDownloadStatus("已导出 1080×1920 高清海报 PNG ✓");
      if (typeof window !== "undefined") {
        window.setTimeout(() => setDownloadStatus(null), 2400);
      }
    } catch {
      setDownloadStatus("导出失败：当前环境不支持 Canvas 导出");
    }
  };

  const handleCopyUrl = async (): Promise<void> => {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(props.shareUrl);
      setCopied(true);
      if (typeof window !== "undefined") {
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="saas-poster-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-poster-modal-title"
      data-testid="qr-poster-modal"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div className="saas-poster-dialog">
        <div className="saas-poster-header">
          <div className="saas-poster-title-wrap">
            <span className="saas-poster-badge">
              <Sparkles size={13} strokeWidth={2.2} />
              <span>高清活动海报生成器</span>
            </span>
            <h2 id="qr-poster-modal-title" className="saas-card-heading">
              扫码推广海报预览
            </h2>
          </div>
          <button
            type="button"
            className="app-drawer-close"
            data-testid="qr-poster-close-btn"
            aria-label="关闭海报预览"
            onClick={props.onClose}
          >
            <X size={16} strokeWidth={2.2} />
          </button>
        </div>

        <div className="saas-poster-body">
          <div className="saas-poster-stage">
            <canvas
              ref={canvasRef}
              width={QR_POSTER_WIDTH}
              height={QR_POSTER_HEIGHT}
              className="saas-poster-canvas"
              data-testid="qr-poster-canvas"
            />
          </div>

          <div className="saas-poster-sidebar">
            <div className="saas-poster-meta-card">
              <div className="saas-poster-meta-title">{props.title}</div>
              {props.subtitle ? (
                <div className="saas-poster-meta-sub">{props.subtitle}</div>
              ) : null}
              <div className="saas-poster-spec-row">
                <span>海报尺寸</span>
                <strong>1080 × 1920 px (9:16)</strong>
              </div>
              <div className="saas-poster-spec-row">
                <span>二维码标准</span>
                <strong>ISO/IEC 18004 · 实扫可用</strong>
              </div>
              <div className="saas-poster-spec-row">
                <span>活动 ID</span>
                <code>{props.activityId}</code>
              </div>
            </div>

            <div className="saas-poster-url-box">
              <span className="app-field-label">C 端落地页链接</span>
              <code className="saas-poster-url-code">{props.shareUrl}</code>
            </div>

            {qrWarning ? (
              <div
                className="app-verify-banner app-verify-fail"
                role="alert"
                data-testid="qr-poster-warning"
              >
                <div className="app-verify-banner-head">
                  <span className="app-verify-tag app-verify-tag-fail saas-inline-flex">
                    <AlertTriangle size={14} strokeWidth={2.2} />
                    <span>链接过长 · 请缩短活动 ID</span>
                  </span>
                </div>
                <p className="app-verify-err-msg">{qrWarning}</p>
              </div>
            ) : null}

            <div className="saas-poster-actions">
              <button
                type="button"
                className="app-btn app-btn-primary app-btn-full saas-btn-icon"
                data-testid="qr-poster-download-btn"
                onClick={handleDownloadPng}
              >
                <Download size={16} strokeWidth={2.2} />
                <span>下载高清海报 PNG</span>
              </button>
              <button
                type="button"
                className="app-btn app-btn-secondary app-btn-full saas-btn-icon"
                data-testid="qr-poster-copy-btn"
                onClick={() => void handleCopyUrl()}
              >
                {copied ? (
                  <>
                    <Check size={15} strokeWidth={2.4} />
                    <span>已复制 C 端链接 ✓</span>
                  </>
                ) : (
                  <>
                    <Copy size={15} strokeWidth={2.2} />
                    <span>复制 C 端链接</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="app-btn app-btn-outline app-btn-full"
                onClick={props.onClose}
              >
                关闭预览
              </button>
            </div>

            {downloadStatus ? (
              <div className="saas-poster-toast" role="status">
                {downloadStatus}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
