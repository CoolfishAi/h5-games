import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./wheel.css";

const DEFAULT_WHEEL_BG = "/assets/nano-banana/wheel-spring-bg.jpg";

const WHEEL_TICKER_ITEMS: readonly string[] = [
  "小酒窝 刚抽中了 瑞幸咖啡券",
  "锦鲤阿琳 抽中了 50元代金券",
  "好运周同学 抽中了 一等奖 定制礼盒",
  "春日小陈 抽中了 年度VIP体验卡",
];

export default function WheelGamePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_WHEEL_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    12382 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText = activeActivity?.skin["centerButtonText"]?.trim() || "立即幸运抽奖";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-wheel-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-wheel-screen">
          <div className="gp-wheel-topbar">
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

            <div className="gpf-marquee" aria-label="中奖播报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...WHEEL_TICKER_ITEMS, ...WHEEL_TICKER_ITEMS].map(
                    (entry, idx) => (
                      <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                        {entry}
                      </span>
                    ),
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className={`gp-wheel-music${muted ? "" : " gp-wheel-music-spin"}`}
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-wheel-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-wheel-hero">
            <h1 className="gp-wheel-crest">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <div className="gp-wheel-ribbon">
              {activeActivity.subtitle ?? "每日免费转盘 · 豪礼抽不停"}
            </div>
          </header>

          <div className="gp-wheel-center">
            <div className="gp-wheel-canvas-wrap">
              <div
                ref={attachStageContainer}
                data-testid="stage-host"
                className="gp-wheel-canvas-host"
              />
            </div>
          </div>

          <div className="gp-wheel-bottom">
            <div className="gp-wheel-proof-row">
              <span className="gp-wheel-proof-chip">
                已有 <strong>{participantCount}</strong> 人参与
              </span>
              <span className="gp-wheel-quota-chip" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次机会
              </span>
            </div>

            <button
              type="button"
              className="gp-wheel-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing
                ? "幸运旋转中..."
                : remaining > 0
                  ? ctaText
                  : "今日机会已用完"}
            </button>

            <nav className="gp-wheel-dock" aria-label="活动功能导航">
              <button
                type="button"
                className="gp-wheel-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={18} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-wheel-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={18} />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-wheel-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={18} />
                <span>排行榜</span>
              </button>
            </nav>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
