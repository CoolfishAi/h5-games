import { ArrowUp, Check, MessageCircle } from "lucide-react";
import type { WorkbenchView } from "../saas-assets.js";
import { encodeQrMatrix } from "./qr-matrix.js";

export interface SiteFooterProps {
  readonly onNavigate: (view: WorkbenchView) => void;
}

const PARTNERS = [
  "企业微信 WeCom",
  "微信支付 WeChat Pay",
  "腾讯云 Tencent Cloud",
  "阿里云 Aliyun",
  "小红书商业生态",
  "抖音开放平台",
] as const;

export function BrandLogoSvg() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#286FF5" />
      <path
        d="M8 16.5C10.8 11.2 17.4 9.5 22.8 12.2C20.5 14.4 20.5 18.6 22.8 20.8C17.4 23.5 10.8 21.8 8 16.5Z"
        fill="#FFFFFF"
      />
      <path d="M22.5 16.5L26.5 12.5V20.5L22.5 16.5Z" fill="#FFAC6E" />
      <circle cx="13.5" cy="15.2" r="1.5" fill="#286FF5" />
    </svg>
  );
}

export function QrCodeSvg(props: {
  readonly size?: number;
  readonly value?: string;
  readonly label?: string;
}) {
  const size = props.size ?? 64;
  const trimmed = props.value?.trim() ?? "";

  if (trimmed.length > 0) {
    try {
      const qr = encodeQrMatrix(trimmed);
      const quiet = 4;
      const viewSize = qr.size + quiet * 2;
      const rects: { readonly x: number; readonly y: number; readonly key: number }[] = [];
      for (let r = 0; r < qr.size; r += 1) {
        for (let c = 0; c < qr.size; c += 1) {
          const idx = r * qr.size + c;
          if (qr.modules[idx] === true) {
            rects.push({ x: c + quiet, y: r + quiet, key: idx });
          }
        }
      }
      return (
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          role="img"
          aria-label={props.label ?? "扫码体验二维码"}
          shapeRendering="crispEdges"
          data-qr-size={qr.size}
        >
          <rect x={0} y={0} width={viewSize} height={viewSize} fill="#FFFFFF" />
          {rects.map((cell) => (
            <rect
              key={cell.key}
              x={cell.x}
              y={cell.y}
              width={1}
              height={1}
              fill="#111827"
            />
          ))}
        </svg>
      );
    } catch {
      // Fallback to decorative icon if input exceeds QR Version 6 capacity
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="2" />
      <rect x="14" y="3" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="2" />
      <rect x="3" y="14" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="2" />
      <rect x="5.5" y="5.5" width="2" height="2" fill="currentColor" />
      <rect x="16.5" y="5.5" width="2" height="2" fill="currentColor" />
      <rect x="5.5" y="16.5" width="2" height="2" fill="currentColor" />
      <path
        d="M14 14h3v3h-3zm4 0h3v3h-3zm-4 4h3v3h-3zm4 4h3v3h-3z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SiteFooter(props: SiteFooterProps) {
  return (
    <footer className="saas-footer">
      <div className="saas-footer-inner">
        <div>
          <h4 className="saas-footer-col-title">生态合作伙伴</h4>
          <div className="saas-partners-row">
            {PARTNERS.map((name) => (
              <span className="saas-partner-pill" key={name}>
                {name}
              </span>
            ))}
          </div>
        </div>

        <div className="saas-footer-divider" />

        <div className="saas-footer-cols">
          <div>
            <h4 className="saas-footer-col-title">关于酷鱼互动</h4>
            <ul className="saas-footer-links">
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("home")}
                >
                  产品介绍与架构
                </button>
              </li>
              <li>企业微信服务商资质</li>
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("pricing")}
                >
                  版本与定价方案
                </button>
              </li>
              <li>渠道合作与私有化部署</li>
            </ul>
          </div>

          <div>
            <h4 className="saas-footer-col-title">核心游戏引擎</h4>
            <ul className="saas-footer-links">
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("gallery")}
                >
                  幸运大转盘 (wheel-lottery)
                </button>
              </li>
              <li>接物红包雨 (falling-catch)</li>
              <li>知识竞答 (quiz-standard)</li>
              <li>九宫格 / 盲盒 (grid-lottery)</li>
              <li>触控刮刮乐 (scratch-card)</li>
            </ul>
          </div>

          <div>
            <h4 className="saas-footer-col-title">营销场景与闭环</h4>
            <ul className="saas-footer-links">
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("cases")}
                >
                  品牌增长客户案例
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("player")}
                >
                  零刷新可视化换皮台
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="saas-footer-link-btn"
                  onClick={() => props.onNavigate("verify")}
                >
                  线下兑换码防重放核销台
                </button>
              </li>
              <li>开放 API 与 Webhook</li>
            </ul>
          </div>

          <div>
            <h4 className="saas-footer-col-title">扫码体验与咨询</h4>
            <div
              style={{
                width: 84,
                height: 84,
                borderRadius: 8,
                background: "#FFFFFF",
                color: "#111827",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 8,
              }}
            >
              <QrCodeSvg size={60} />
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)" }}>
              企微顾问 1v1 产品演示
            </div>
          </div>
        </div>

        <div className="saas-footer-divider" />

        <div className="saas-footer-legal">
          Copyright © 2026 CoolfishAI 酷鱼互动 H5 营销引擎平台 · 企业级活动营销 SaaS ·
          PostgreSQL + Redis 生产级闭环
        </div>
      </div>
    </footer>
  );
}

export function FloatingServiceBar(props: {
  readonly onOpenVerify: () => void;
  readonly onOpenPricing: () => void;
}) {
  const scrollToTop = (): void => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <aside className="saas-floating-bar" aria-label="快捷工具栏">
      <button
        type="button"
        className="saas-floating-btn saas-floating-btn-primary"
        onClick={props.onOpenPricing}
      >
        <MessageCircle size={18} strokeWidth={2} />
        <span>咨询</span>
      </button>
      <div className="saas-floating-sep" />
      <button
        type="button"
        className="saas-floating-btn"
        onClick={props.onOpenVerify}
      >
        <Check size={18} strokeWidth={2.2} />
        <span>核销</span>
      </button>
      <div className="saas-floating-sep" />
      <button type="button" className="saas-floating-btn" onClick={scrollToTop}>
        <ArrowUp size={18} strokeWidth={2.2} />
        <span>置顶</span>
      </button>
    </aside>
  );
}
