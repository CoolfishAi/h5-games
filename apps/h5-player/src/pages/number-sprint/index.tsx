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
import "./number-sprint.css";

const DEFAULT_NUMBER_SPRINT_BG = assetUrl(
  "/assets/nano-banana/number-sprint-stage-bg.jpg",
);

export default function NumberSprintPage(props: GamePageProps) {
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
    DEFAULT_NUMBER_SPRINT_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 50;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 30;
  const totalDurationMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalDurationMs;
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / Math.max(1, totalDurationMs)) * 100),
  );
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-ns-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-ns-screen">
          {!isReady ? (
            <header className="gp-ns-hud" aria-label="极速排数实时战绩">
              <div className="gp-ns-hud-row">
                <div className="gp-ns-score-chip">
                  <span className="gp-ns-score-label">当前得分</span>
                  <strong className="gp-ns-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-ns-hud-right">
                  {shellData.combo >= 3 ? (
                    <span className="gp-ns-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连击</span>
                    </span>
                  ) : (
                    <span className="gp-ns-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-ns-timer-pill${remainingMs <= 6000 && isPlaying ? " gp-ns-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-ns-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-ns-timer-track" aria-hidden="true">
                <div
                  className="gp-ns-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-ns-runtime-wrap${isReady ? " gp-ns-runtime-hidden" : " gp-ns-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-ns-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-ns-cover">
              <div className="gp-ns-cover-top">
                <div className="gp-ns-top-left">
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
                  <span className="gp-ns-badge-pill">
                    限时 {durationSec}s · 专注挑战
                  </span>
                </div>
                <div className="gp-ns-top-right">
                  <button
                    type="button"
                    className="gp-ns-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-ns-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-ns-hero">
                <span className="gp-ns-kicker">舒尔特方格 · 视觉冲刺</span>
                <h1 className="gp-ns-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-ns-sub">
                  {activeActivity.subtitle ??
                    `按 1→N² 升序点击 · 满 ${minScore} 分立即抽奖`}
                </p>
              </header>

              <div className="gp-ns-spacer" aria-hidden="true" />

              <footer className="gp-ns-cover-bottom">
                <div className="gp-ns-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-ns-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-brain-bolt" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始极速排数" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-ns-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-ns-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ns-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>专注榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ns-dock-btn"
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
                <p>正在核算本局极速排数战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
