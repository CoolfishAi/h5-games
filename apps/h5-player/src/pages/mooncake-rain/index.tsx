import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./mooncake-rain.css";

const DEFAULT_MOONCAKE_BG = "/assets/nano-banana/midautumn-mooncake-bg.jpg";

export default function MooncakeRainPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(
    activeActivity?.skin,
    DEFAULT_MOONCAKE_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 50;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 15;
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
      stageClassName="gp-moon-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-moon-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-moon-canvas-host"
          />

          {isReady ? (
            <div className="gp-moon-cover">
              <div className="gp-moon-cover-top">
                <div className="gp-moon-top-left">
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
                  <span className="gp-moon-phase-pill">
                    <UiIcon name="ui-mooncake-moon" size={14} className="h5p-ui-icon-inline" />
                    限时 {durationSec}s · 桂花盈月
                  </span>
                </div>

                <div className="gp-moon-top-right">
                  <button
                    type="button"
                    className="gp-moon-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-mooncake-moon" size={15} className="h5p-ui-icon-inline" />
                    <span>活动锦囊</span>
                  </button>
                  <button
                    type="button"
                    className="gp-moon-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-moon-hero">
                <span className="gp-moon-poetry-tag">花好月圆 · 玉兔迎福</span>
                <h1 className="gp-moon-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-moon-subtitle">
                  {activeActivity.subtitle ??
                    `移动玉兔篮接月饼与金桂 · 满${minScore}分抽中秋礼盒`}
                </p>
              </header>

              <div className="gp-moon-sky-spacer" aria-hidden="true" />

              <div className="gp-moon-cover-bottom">
                <div className="gp-moon-goal-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-moon-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  {remaining > 0 ? (
                    <>
                      <UiIcon name="ui-mooncake-moon" size={20} className="h5p-ui-icon-inline" />
                      <span>开始接月饼</span>
                    </>
                  ) : (
                    "今日次数已用完"
                  )}
                </button>

                <div className="gp-moon-mini-links">
                  <button
                    type="button"
                    className="gp-moon-mini-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-moon-mini-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>高分榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-moon-mini-btn"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>规则</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {isPlaying ? (
            <header className="gp-moon-hud" aria-label="中秋接月饼实时计分">
              <div className="gp-moon-hud-row">
                <div className="gp-moon-player-chip">
                  <span className="gp-moon-avatar" aria-hidden="true">
                    <UiIcon name="jade-rabbit" size={22} />
                  </span>
                  <div className="gp-moon-score-meta">
                    <span className="gp-moon-player-name">
                      {shellData.init.participant.displayName}
                    </span>
                    <span className="gp-moon-score-num">
                      {shellData.score}
                      <small> 分</small>
                    </span>
                  </div>
                </div>

                <div className="gp-moon-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-moon-combo-tag">
                      <UiIcon name="ui-sparkle-star" size={14} className="h5p-ui-icon-inline" />
                      {shellData.combo}连击
                    </span>
                  ) : (
                    <span className="gp-moon-target-tag">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-moon-timer-num${remainingMs <= 5000 ? " gp-moon-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-moon-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <div className="gp-moon-timer-track" aria-hidden="true">
                <div
                  className="gp-moon-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算中秋战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
