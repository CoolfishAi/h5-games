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
import "./whack-mole.css";

const DEFAULT_MOLE_BG = assetUrl("/assets/nano-banana/whack-mole-stage-bg.jpg");

export default function WhackMolePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_MOLE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 20;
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
      stageClassName="gp-wm-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-wm-screen">
          {!isReady ? (
            <header className="gp-wm-hud" aria-label="打地鼠实时战绩">
              <div className="gp-wm-hud-row">
                <div className="gp-wm-score-chip">
                  <span className="gp-wm-score-label">当前得分</span>
                  <strong className="gp-wm-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-wm-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-wm-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连击</span>
                    </span>
                  ) : (
                    <span className="gp-wm-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-wm-timer-pill${remainingMs <= 5000 && isPlaying ? " gp-wm-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-wm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-wm-timer-track" aria-hidden="true">
                <div
                  className="gp-wm-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-wm-runtime-wrap${isReady ? " gp-wm-runtime-hidden" : " gp-wm-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-wm-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-wm-cover">
              <div className="gp-wm-cover-top">
                <div className="gp-wm-top-left">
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
                  <span className="gp-wm-badge-pill">
                    限时 {durationSec}s · 反应挑战
                  </span>
                </div>
                <div className="gp-wm-top-right">
                  <button
                    type="button"
                    className="gp-wm-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-wm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-wm-hero">
                <span className="gp-wm-kicker">草地嘉年华 · 极速敲击</span>
                <h1 className="gp-wm-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-wm-sub">
                  {activeActivity.subtitle ??
                    `敲中萌鼠与金鼠赢高分 · 满 ${minScore} 分抽大奖`}
                </p>
              </header>

              <div className="gp-wm-spacer" aria-hidden="true" />

              <footer className="gp-wm-cover-bottom">
                <div className="gp-wm-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-wm-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="hammer" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始打地鼠" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-wm-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-wm-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-wm-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>高分榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-wm-dock-btn"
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
                <p>正在核算本局打地鼠战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
