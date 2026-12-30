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
import "./memory-match.css";

const DEFAULT_MM_BG = assetUrl("/assets/nano-banana/memory-match-stage-bg.jpg");

export default function MemoryMatchPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_MM_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 40;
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
      stageClassName="gp-mm-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-mm-screen">
          {isPlaying ? (
            <header className="gp-mm-hud" aria-label="记忆翻翻乐实时计分">
              <div className="gp-mm-hud-row">
                <div className="gp-mm-score-chip">
                  <span className="gp-mm-score-label">翻牌得分</span>
                  <strong className="gp-mm-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-mm-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-mm-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连消</span>
                    </span>
                  ) : (
                    <span className="gp-mm-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-mm-timer-pill${remainingMs <= 5000 ? " gp-mm-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-mm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-mm-timer-track" aria-hidden="true">
                <div
                  className="gp-mm-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-mm-runtime-wrap${isReady ? " gp-mm-runtime-hidden" : ""}`}
            aria-hidden={isReady ? "true" : undefined}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-mm-stage-host"
            />
          </div>

          {isReady ? (
            <div className="gp-mm-cover">
              <div className="gp-mm-cover-top">
                <div className="gp-mm-top-left">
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
                  <span className="gp-mm-badge-pill">
                    {durationSec}秒 · 4×4 记忆翻牌
                  </span>
                </div>
                <div className="gp-mm-top-right">
                  <button
                    type="button"
                    className="gp-mm-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-mm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-mm-hero">
                <span className="gp-mm-kicker">国潮雅阁 · 最强大脑对对碰</span>
                <h1 className="gp-mm-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-mm-sub">
                  {activeActivity.subtitle ??
                    `配对 +20、清盘 +40 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-mm-preview-card" aria-hidden="true">
                <img
                  src={assetUrl("/assets/nano-banana/memory-card-back.jpg")}
                  alt=""
                  className="gp-mm-preview-img"
                />
              </div>

              <footer className="gp-mm-cover-bottom">
                <div className="gp-mm-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-mm-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-playing-card" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开局记忆翻牌" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-mm-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-mm-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-mm-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>脑力榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-mm-dock-btn"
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
                <p>正在核算本局记忆翻牌战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
