import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./dice-bobing.css";

const DEFAULT_BOBING_BG = assetUrl("/assets/nano-banana/dice-bobing-stage-bg.jpg");

const BOBING_TICKER_ITEMS: readonly string[] = [
  "状元郎阿泽 博出 状元大奖 · 尊享定制礼盒",
  "明月小琳 博出 对堂好礼 · 广式月饼礼盒",
  "幸运大鹏 博出 三红福利 · 现磨咖啡通兑券",
  "福星小陈 博出 一秀好礼 · 20 元无门槛券",
];

export default function DiceBobingPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BOBING_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    14920 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "掷骰博状元";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-db-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-db-screen">
          <div className="gp-db-topbar">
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

            <div className="gpf-marquee" aria-label="博饼喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-mooncake-moon" size={15} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...BOBING_TICKER_ITEMS, ...BOBING_TICKER_ITEMS].map(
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
              className="gp-db-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-db-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-db-hero">
            <h1 className="gp-db-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <div className="gp-db-ranks" aria-label="博饼等级说明">
              <span className="gp-db-rank-chip">状元 · 四红</span>
              <span className="gp-db-rank-chip">对堂 · 顺子</span>
              <span className="gp-db-rank-chip">三红 · 一秀</span>
            </div>
          </header>

          <div className="gp-db-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-db-stage-host"
            />
          </div>

          <footer className="gp-db-footer">
            <div className="gp-db-stats">
              <span className="gp-db-stat-pill">
                已有 <strong>{participantCount}</strong> 人博饼
              </span>
              <span className="gp-db-stat-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次
              </span>
            </div>

            <button
              type="button"
              className="gp-db-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-sparkle-star" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "六骰落碗翻滚中..."
                  : remaining > 0
                    ? ctaText
                    : "今日次数已用完"}
              </span>
            </button>

            <nav className="gp-db-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-db-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-db-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                <span>博饼规则</span>
              </button>
              <button
                type="button"
                className="gp-db-dock-btn"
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
