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
import "./piano-tiles.css";

const DEFAULT_PIANO_BG = assetUrl("/assets/nano-banana/piano-tiles-stage-bg.jpg");

export default function PianoTilesPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_PIANO_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 80;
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
      stageClassName="gp-pt-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-pt-screen">
          {!isReady ? (
            <header className="gp-pt-hud" aria-label="音律实时战绩">
              <div className="gp-pt-hud-row">
                <div className="gp-pt-score-chip">
                  <span className="gp-pt-score-label">音律得分</span>
                  <strong className="gp-pt-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-pt-hud-right">
                  {shellData.combo >= 3 ? (
                    <span className="gp-pt-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连击</span>
                    </span>
                  ) : (
                    <span className="gp-pt-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-pt-timer-pill${remainingMs <= 5000 && isPlaying ? " gp-pt-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-pt-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-pt-timer-track" aria-hidden="true">
                <div
                  className="gp-pt-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-pt-runtime-wrap${isReady ? " gp-pt-runtime-hidden" : " gp-pt-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-pt-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-pt-cover">
              <div className="gp-pt-cover-top">
                <div className="gp-pt-top-left">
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
                  <span className="gp-pt-badge-pill">
                    限时 {durationSec}s · 音律手速
                  </span>
                </div>
                <div className="gp-pt-top-right">
                  <button
                    type="button"
                    className="gp-pt-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-pt-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-pt-hero">
                <span className="gp-pt-kicker">星空琴键 · 四轨节拍赛</span>
                <h1 className="gp-pt-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-pt-sub">
                  {activeActivity.subtitle ??
                    `精准踩中音块赢连击 · 满 ${minScore} 分立即抽好礼`}
                </p>
              </header>

              <div className="gp-pt-preview-lanes" aria-hidden="true">
                <div className="gp-pt-lane-demo">
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile gp-pt-demo-active">♪</span>
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile" />
                </div>
                <div className="gp-pt-lane-demo">
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile gp-pt-demo-active">♫</span>
                  <span className="gp-pt-demo-tile" />
                </div>
                <div className="gp-pt-lane-demo">
                  <span className="gp-pt-demo-tile gp-pt-demo-active">♪</span>
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile" />
                  <span className="gp-pt-demo-tile" />
                </div>
              </div>

              <footer className="gp-pt-cover-bottom">
                <div className="gp-pt-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-pt-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始奏响节拍" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-pt-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-pt-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-pt-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>音律榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-pt-dock-btn"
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
                <p>正在核算本局节奏战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
