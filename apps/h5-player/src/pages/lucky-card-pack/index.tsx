import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./lucky-card-pack.css";

const DEFAULT_PACK_BG = assetUrl("/assets/nano-banana/lucky-card-pack-stage-bg.jpg");

const PACK_TICKER: readonly string[] = [
  "星穹阿哲 拆出 SSR 限定潮玩手办！",
  "极光小雪 开出 SR 蓝牙降噪耳机",
  "凌云玩家 喜提 影音VIP月卡",
  "蓝莓汽水 收获 30元盲盒代金券",
];

export default function LuckyCardPackPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const {
    state,
    shellData,
    activeActivity,
    muted,
    attachStageContainer,
    setKitTab,
    toggleMute,
    startLotteryDraw,
  } = controller;

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_PACK_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "撕开星耀卡包";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-lcp-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-lcp-screen">
          <div className="gp-lcp-topbar">
            {onBack ? (
              <button
                type="button"
                className="gpf-back-btn"
                aria-label="返回活动广场"
                onClick={onBack}
              >
                <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}

            <div className="gpf-marquee" aria-label="出卡播报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...PACK_TICKER, ...PACK_TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-lcp-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-lcp-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-lcp-hero">
            <span className="gp-lcp-kicker">全息镭射 · 撕封出闪卡</span>
            <h1 className="gp-lcp-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-lcp-sub">
              {activeActivity.subtitle ?? "滑动撕开卡包顶封，滑出惊喜好礼"}
            </p>
          </header>

          <div className="gp-lcp-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-lcp-stage-host"
            />
          </div>

          <footer className="gp-lcp-bottom">
            <div className="gp-lcp-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              包卡袋
            </div>

            <button
              type="button"
              className="gp-lcp-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name={"ui-card-foil" as Parameters<typeof UiIcon>[0]["name"]}
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "镭射撕封开卡中..."
                  : remaining > 0
                    ? ctaText
                    : "今日卡包已拆完"}
              </span>
            </button>

            <nav className="gp-lcp-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-lcp-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-lcp-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-lcp-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>欧皇榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
