import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./flip-card.css";

const DEFAULT_FLIP_BG = "/assets/nano-banana/flip-card-table-bg.jpg";

const FLIP_TICKER_ITEMS: readonly string[] = [
  "翠羽小乔 翻出了 轻奢翡翠香薰礼盒",
  "影迷阿泽 翻出了 VIP双人电影通兑码",
  "茶香小悦 翻出了 国风原叶奶茶券",
];

export default function FlipCardPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_FLIP_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "随机翻一张";

  const topPrizes = (activeActivity?.prizes ?? [])
    .filter((p) => p.kind !== "none")
    .slice(0, 3);

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-flip-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-flip-screen">
          <div className="gp-flip-topbar">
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

            <div className="gpf-marquee" aria-label="翻牌喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-playing-card" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...FLIP_TICKER_ITEMS, ...FLIP_TICKER_ITEMS].map(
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
              className="gp-flip-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-flip-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-flip-hero">
            <div className="gp-flip-emblem">
              <h1 className="gp-flip-title">
                {formatMainTitle(activeActivity.title)}
              </h1>
            </div>
            <div className="gp-flip-prizes-strip">
              {topPrizes.map((prize) => (
                <span className="gp-flip-prize-pill" key={prize.prizeId}>
                  ✦ {prize.name}
                </span>
              ))}
            </div>
          </header>

          <div className="gp-flip-center">
            <div className="gp-flip-mat">
              <div
                ref={attachStageContainer}
                data-testid="stage-host"
                className="gp-flip-stage-host"
              />
            </div>
          </div>

          <div className="gp-flip-bottom">
            <div className="gp-flip-meta">
              <span className="gp-flip-quota" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次翻牌机会
              </span>
            </div>

            <button
              type="button"
              className="gp-flip-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? (
                "好运福牌翻转中..."
              ) : remaining > 0 ? (
                <>
                  <UiIcon name="ui-playing-card" size={18} className="h5p-ui-icon-inline" />
                  <span>{ctaText}</span>
                </>
              ) : (
                "今日机会已用完"
              )}
            </button>

            <nav className="gp-flip-dock" aria-label="活动功能导航">
              <button
                type="button"
                className="gp-flip-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-flip-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-flip-dock-btn"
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
