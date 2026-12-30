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
import "./link-match.css";

const DEFAULT_LM_BG = assetUrl("/assets/nano-banana/link-match-stage-bg.jpg");

export default function LinkMatchPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_LM_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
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
      stageClassName="gp-lm-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-lm-screen">
          {isPlaying ? (
            <header className="gp-lm-hud" aria-label="萌宠连连看实时计分">
              <div className="gp-lm-hud-row">
                <div className="gp-lm-score-chip">
                  <span className="gp-lm-score-label">连消得分</span>
                  <strong className="gp-lm-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-lm-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-lm-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连消</span>
                    </span>
                  ) : (
                    <span className="gp-lm-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-lm-timer-pill${remainingMs <= 5000 ? " gp-lm-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-lm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-lm-timer-track" aria-hidden="true">
                <div
                  className="gp-lm-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-lm-runtime-wrap${isReady ? " gp-lm-runtime-hidden" : ""}`}
            aria-hidden={isReady ? "true" : undefined}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-lm-stage-host"
            />
          </div>

          {isReady ? (
            <div className="gp-lm-cover">
              <div className="gp-lm-cover-top">
                <div className="gp-lm-top-left">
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
                  <span className="gp-lm-badge-pill">
                    {durationSec}秒 · 6×6 经典连连看
                  </span>
                </div>
                <div className="gp-lm-top-right">
                  <button
                    type="button"
                    className="gp-lm-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-lm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-lm-hero">
                <span className="gp-lm-kicker">糖果乐园 · 疾速连线消除</span>
                <h1 className="gp-lm-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-lm-sub">
                  {activeActivity.subtitle ??
                    `两折连消 +15、清盘 +60 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-lm-preview-row" aria-hidden="true">
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-1.jpg")}
                  alt=""
                  className="gp-lm-tile-chip"
                />
                <span className="gp-lm-link-line" />
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-6.jpg")}
                  alt=""
                  className="gp-lm-tile-chip"
                />
                <span className="gp-lm-link-line" />
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-2.jpg")}
                  alt=""
                  className="gp-lm-tile-chip"
                />
              </div>

              <footer className="gp-lm-cover-bottom">
                <div className="gp-lm-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-lm-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始萌宠连连看" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-lm-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-lm-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-lm-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>疾速榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-lm-dock-btn"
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
                <p>正在核算本局连连看战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
