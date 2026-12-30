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
import "./color-stroop.css";

const DEFAULT_COLOR_STROOP_BG = assetUrl(
  "/assets/nano-banana/color-stroop-stage-bg.jpg",
);

export default function ColorStroopPage(props: GamePageProps) {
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
    DEFAULT_COLOR_STROOP_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 50;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 25;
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
      stageClassName="gp-cs-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-cs-screen">
          {!isReady ? (
            <header className="gp-cs-hud" aria-label="颜色大作战实时战绩">
              <div className="gp-cs-hud-row">
                <div className="gp-cs-score-chip">
                  <span className="gp-cs-score-label">当前得分</span>
                  <strong className="gp-cs-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-cs-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-cs-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连击</span>
                    </span>
                  ) : (
                    <span className="gp-cs-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-cs-timer-pill${remainingMs <= 5000 && isPlaying ? " gp-cs-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-cs-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-cs-timer-track" aria-hidden="true">
                <div
                  className="gp-cs-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-cs-runtime-wrap${isReady ? " gp-cs-runtime-hidden" : " gp-cs-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-cs-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-cs-cover">
              <div className="gp-cs-cover-top">
                <div className="gp-cs-top-left">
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
                  <span className="gp-cs-badge-pill">
                    限时 {durationSec}s · 脑力挑战
                  </span>
                </div>
                <div className="gp-cs-top-right">
                  <button
                    type="button"
                    className="gp-cs-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-cs-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-cs-hero">
                <span className="gp-cs-kicker">斯特鲁普 · 墨色辨识</span>
                <h1 className="gp-cs-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-cs-sub">
                  {activeActivity.subtitle ??
                    `忽略字义只选墨水颜色 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-cs-spacer" aria-hidden="true" />

              <footer className="gp-cs-cover-bottom">
                <div className="gp-cs-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-cs-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-brain-bolt" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始颜色挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-cs-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-cs-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-cs-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>脑力榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-cs-dock-btn"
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
                <p>正在核算本局颜色大作战战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
