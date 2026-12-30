import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import { ChevronLeft } from "lucide-react";
import type { GamePageProps } from "../types.js";
import "./blindbox.css";

const DEFAULT_BLINDBOX_BG = "/assets/nano-banana/blindbox-popart-bg.jpg";

export default function BlindBoxPage(props: GamePageProps) {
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
    DEFAULT_BLINDBOX_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "随机拆盒";

  const highlightPrizes = (activeActivity?.prizes ?? [])
    .filter((prize) => prize.kind !== "none")
    .slice(0, 3);

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-box-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-box-screen">
          <div className="gp-box-topbar">
            <div className="gp-box-top-left">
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
              <span className="gp-box-quota-badge" data-testid="quota-pill">
                <UiIcon name="ui-sparkle-star" size={14} className="h5p-ui-icon-inline" />
                今日可拆{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                盒
              </span>
            </div>

            <div className="gp-box-top-right">
              <button
                type="button"
                className="gp-box-mute-btn"
                data-testid="mute-btn"
                aria-label={muted ? "开启音效" : "静音"}
                onClick={toggleMute}
              >
                <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
              </button>
              <button
                type="button"
                className="gp-box-kit-btn"
                data-testid="kit-trigger"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="jade-rabbit" size={15} className="h5p-ui-icon-inline" />
                <span>锦囊</span>
              </button>
            </div>
          </div>

          <header className="gp-box-hero">
            <h1 className="gp-box-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <div className="gp-box-rarity-row" aria-label="热门奖池预览">
              {highlightPrizes.map((prize, index) => (
                <span
                  key={prize.prizeId}
                  className={`gp-box-rarity-chip${index === 0 ? " gp-box-rarity-ssr" : ""}`}
                >
                  {index === 0 ? (
                    <>
                      <UiIcon name="ui-sparkle-star" size={13} className="h5p-ui-icon-inline" />
                      <span>隐藏款 · </span>
                    </>
                  ) : (
                    <UiIcon name="ui-ticket" size={13} className="h5p-ui-icon-inline" />
                  )}
                  {prize.name}
                </span>
              ))}
            </div>
          </header>

          <div className="gp-box-center">
            <div className="gp-box-showcase">
              <div className="gp-box-showcase-header">
                <span>点击任意盲盒立即揭晓</span>
                <span className="gp-box-showcase-tag">SSR 概率 UP</span>
              </div>
              <div className="gp-box-board-wrap">
                <div
                  ref={attachStageContainer}
                  data-testid="stage-host"
                  className="gp-box-board-host"
                />
              </div>
            </div>
          </div>

          <div className="gp-box-bottom">
            <button
              type="button"
              className="gp-box-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? (
                "正在拆开神秘盲盒..."
              ) : remaining > 0 ? (
                <>
                  <UiIcon name="ui-sparkle-star" size={18} className="h5p-ui-icon-inline" />
                  <span>{ctaText}</span>
                </>
              ) : (
                "今日拆盒机会已用完"
              )}
            </button>

            <div className="gp-box-sub-actions">
              <button
                type="button"
                className="gp-box-glass-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>盲盒柜</span>
              </button>
              <button
                type="button"
                className="gp-box-glass-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} className="h5p-ui-icon-inline" />
                <span>规则</span>
              </button>
              <button
                type="button"
                className="gp-box-glass-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} className="h5p-ui-icon-inline" />
                <span>榜单</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
