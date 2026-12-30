import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./nine-grid.css";

const DEFAULT_NINE_GRID_BG = "/assets/nano-banana/nine-grid-carnival-bg.jpg";

const CARNIVAL_TICKER_ITEMS: readonly string[] = [
  "可乐加冰 抽中了 降噪蓝牙耳机",
  "奶茶控小敏 抽中了 霸王茶姬券",
  "幸运星大宇 抽中了 20元立减券",
  "锦鲤小周 抽中了 季度黑金会员",
];

const TOP_BULBS = [0, 1, 2, 3, 4, 5, 6] as const;
const SIDE_BULBS = [0, 1, 2, 3, 4] as const;

export default function NineGridPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(
    activeActivity?.skin,
    DEFAULT_NINE_GRID_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "启动跑马灯抽奖";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-grid-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-grid-screen">
          <div className="gp-grid-topbar">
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

            <div className="gpf-marquee" aria-label="嘉年华中奖喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-wheel-mini" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...CARNIVAL_TICKER_ITEMS, ...CARNIVAL_TICKER_ITEMS].map(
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
              className="gp-grid-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-grid-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-grid-hero">
            <div className="gp-grid-ribbon-banner">
              <h1 className="gp-grid-title">
                {formatMainTitle(activeActivity.title)}
              </h1>
            </div>
            <p className="gp-grid-subtitle">
              {activeActivity.subtitle ?? "跑马灯精准落点 · 点击中间按钮开抽"}
            </p>
          </header>

          <div className="gp-grid-center">
            <div
              className={`gp-arcade-bezel${isDrawing ? " gp-arcade-bezel-fast" : ""}`}
            >
              <div
                className="gp-bezel-bulbs-row gp-bezel-bulbs-top"
                aria-hidden="true"
              >
                {TOP_BULBS.map((idx) => (
                  <span
                    key={`t-${idx}`}
                    className={`gp-led-bulb${idx % 2 === 1 ? " gp-led-odd" : ""}`}
                  />
                ))}
              </div>
              <div
                className="gp-bezel-bulbs-row gp-bezel-bulbs-bottom"
                aria-hidden="true"
              >
                {TOP_BULBS.map((idx) => (
                  <span
                    key={`b-${idx}`}
                    className={`gp-led-bulb${idx % 2 === 0 ? " gp-led-odd" : ""}`}
                  />
                ))}
              </div>
              <div
                className="gp-bezel-bulbs-col gp-bezel-bulbs-left"
                aria-hidden="true"
              >
                {SIDE_BULBS.map((idx) => (
                  <span
                    key={`l-${idx}`}
                    className={`gp-led-bulb${idx % 2 === 0 ? " gp-led-odd" : ""}`}
                  />
                ))}
              </div>
              <div
                className="gp-bezel-bulbs-col gp-bezel-bulbs-right"
                aria-hidden="true"
              >
                {SIDE_BULBS.map((idx) => (
                  <span
                    key={`r-${idx}`}
                    className={`gp-led-bulb${idx % 2 === 1 ? " gp-led-odd" : ""}`}
                  />
                ))}
              </div>

              <div
                ref={attachStageContainer}
                data-testid="stage-host"
                className="gp-grid-board-host"
              />
            </div>
          </div>

          <div className="gp-grid-bottom">
            <div className="gp-grid-meta-strip">
              <span className="gp-grid-quota-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次机会
              </span>
            </div>

            <button
              type="button"
              className="gp-grid-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing
                ? "跑马灯狂奔中..."
                : remaining > 0
                  ? ctaText
                  : "今日机会已用完"}
            </button>

            <nav className="gp-grid-dock" aria-label="活动功能导航">
              <button
                type="button"
                className="gp-grid-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-grid-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-grid-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} className="h5p-ui-icon-inline" />
                <span>排行榜</span>
              </button>
            </nav>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
