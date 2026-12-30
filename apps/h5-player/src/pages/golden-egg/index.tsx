import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./golden-egg.css";

const DEFAULT_EGG_BG = "/assets/nano-banana/golden-egg-stage-bg.jpg";

const EGG_TICKER_ITEMS: readonly string[] = [
  "好运小赵 砸出了 一等奖 尊享定制礼盒",
  "锦鲤小周 砸出了 50元无门槛购物券",
  "奶茶星人 砸出了 现磨美式咖啡券",
  "金锤达人 砸出了 黑金季度会员卡",
];

export default function GoldenEggPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_EGG_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    18620 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "挥锤砸金蛋";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-egg-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-egg-screen">
          <div className="gp-egg-topbar">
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

            <div className="gpf-marquee" aria-label="砸蛋喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="hammer" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...EGG_TICKER_ITEMS, ...EGG_TICKER_ITEMS].map(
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
              className="gp-egg-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-egg-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-egg-hero">
            <div className="gp-egg-plaque">
              <h1 className="gp-egg-title">
                {formatMainTitle(activeActivity.title)}
              </h1>
            </div>
            <p className="gp-egg-sub">
              {activeActivity.subtitle ?? "点击任意金蛋挥锤破壳赢好礼"}
            </p>
          </header>

          <div className="gp-egg-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-egg-stage-host"
            />
          </div>

          <div className="gp-egg-bottom">
            <div className="gp-egg-proof-row">
              <span className="gp-egg-chip">
                已有 <strong>{participantCount}</strong> 人开锤
              </span>
              <span className="gp-egg-chip" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                把金锤
              </span>
            </div>

            <button
              type="button"
              className="gp-egg-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? (
                "金锤破壳中..."
              ) : remaining > 0 ? (
                <>
                  <UiIcon name="hammer" size={20} className="h5p-ui-icon-inline" />
                  <span>{ctaText}</span>
                </>
              ) : (
                "今日金锤已用完"
              )}
            </button>

            <nav className="gp-egg-dock" aria-label="活动功能导航">
              <button
                type="button"
                className="gp-egg-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-egg-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-egg-dock-btn"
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
