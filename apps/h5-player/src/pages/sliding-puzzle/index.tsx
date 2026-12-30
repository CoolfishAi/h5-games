import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./sliding-puzzle.css";

const DEFAULT_SP_BG = assetUrl("/assets/nano-banana/sliding-puzzle-stage-bg.jpg");

export default function SlidingPuzzlePage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const {
    state,
    shellData,
    activeActivity,
    muted,
    attachStageContainer,
    setKitTab,
    toggleMute,
    startScoreGame,
  } = controller;

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_SP_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 40;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 45;
  const totalDurationMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalDurationMs;
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / Math.max(1, totalDurationMs)) * 100),
  );
  const isPlaying = state.kind === "playing";
  const isReady = state.kind === "ready";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-sp-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-sp-screen">
          {isPlaying ? (
            <header className="gp-sp-hud" aria-label="极速九宫拼图实时计分">
              <div className="gp-sp-hud-row">
                <div className="gp-sp-score-chip">
                  <span className="gp-sp-score-label">拼图积分</span>
                  <strong className="gp-sp-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-sp-hud-right">
                  {shellData.combo >= 1 ? (
                    <span className="gp-sp-combo-pill">
                      <UiIcon name="ui-sparkle-star" size={14} className="h5p-ui-icon-inline" />
                      <span>已拼 {shellData.combo} 幅</span>
                    </span>
                  ) : (
                    <span className="gp-sp-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-sp-timer-pill${remainingMs <= 5000 ? " gp-sp-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-sp-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-sp-timer-track" aria-hidden="true">
                <div
                  className="gp-sp-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-sp-runtime-wrap${isReady ? " gp-sp-runtime-hidden" : ""}`}
            aria-hidden={isReady ? "true" : undefined}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-sp-stage-host"
            />
          </div>

          {isReady ? (
            <div className="gp-sp-cover">
              <div className="gp-sp-cover-top">
                <div className="gp-sp-top-left">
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
                  <span className="gp-sp-badge-pill">
                    {durationSec}秒 · 3×3 九宫格拼图
                  </span>
                </div>
                <div className="gp-sp-top-right">
                  <button
                    type="button"
                    className="gp-sp-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-sp-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-sp-hero">
                <span className="gp-sp-kicker">手作工坊 · 嘉年华拼图大赛</span>
                <h1 className="gp-sp-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-sp-sub">
                  {activeActivity.subtitle ??
                    `滑动拼块归位 +5、整幅 +80 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-sp-preview-frame" aria-hidden="true">
                <img
                  src={assetUrl("/assets/nano-banana/puzzle-festival-art.jpg")}
                  alt=""
                  className="gp-sp-preview-img"
                />
              </div>

              <footer className="gp-sp-cover-bottom">
                <div className="gp-sp-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-sp-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始极速拼图" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-sp-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-sp-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-sp-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>匠人榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-sp-dock-btn"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>规则</span>
                  </button>
                </nav>
              </footer>
            </div>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局拼图战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
