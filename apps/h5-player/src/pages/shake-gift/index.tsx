import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./shake-gift.css";

const DEFAULT_SHAKE_BG = assetUrl("/assets/nano-banana/shake-gift-stage-bg.jpg");

const SHAKE_TICKER_ITEMS: readonly string[] = [
  "派对星人 摇出了 派对锦鲤 定制礼盒",
  "电影爱好者 摇出了 VIP 双人电影通兑码",
  "甜品控小晴 摇出了 人气鲜奶茶免单券",
  "幸运大锤 摇出了 30 元狂欢立减券",
];

export default function ShakeGiftPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_SHAKE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    19450 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "摇一摇抽好礼";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-shake-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-shake-screen">
          <div className="gp-shake-topbar">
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

            <div className="gpf-marquee" aria-label="中奖快报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={15} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...SHAKE_TICKER_ITEMS, ...SHAKE_TICKER_ITEMS].map(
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
              className="gp-shake-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-shake-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-shake-hero">
            <span className="gp-shake-kicker">摇出惊喜 · 全民福利派对</span>
            <h1 className="gp-shake-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-shake-sub">
              {activeActivity.subtitle ?? "摇动手机或点击礼盒，即刻揭晓大奖"}
            </p>
          </header>

          <div className="gp-shake-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-shake-stage-host"
            />
          </div>

          <footer className="gp-shake-footer">
            <div className="gp-shake-stats">
              <span className="gp-shake-stat-pill">
                已有 <strong>{participantCount}</strong> 人摇礼
              </span>
              <span className="gp-shake-stat-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次
              </span>
            </div>

            <button
              type="button"
              className="gp-shake-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-gift-box" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "礼盒狂欢摇动中..."
                  : remaining > 0
                    ? ctaText
                    : "今日次数已用完"}
              </span>
            </button>

            <nav className="gp-shake-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-shake-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-shake-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-shake-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                <span>排行榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
