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
import "./money-count.css";

const DEFAULT_MONEY_BG = assetUrl("/assets/nano-banana/money-count-stage-bg.jpg");

export default function MoneyCountPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_MONEY_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 100;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 15;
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
      stageClassName="gp-mc-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-mc-screen">
          {!isReady ? (
            <header className="gp-mc-hud" aria-label="数钱实时战绩">
              <div className="gp-mc-hud-row">
                <div className="gp-mc-score-chip">
                  <span className="gp-mc-score-label">手速得分</span>
                  <strong className="gp-mc-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-mc-hud-right">
                  {shellData.combo >= 5 ? (
                    <span className="gp-mc-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连滑</span>
                    </span>
                  ) : (
                    <span className="gp-mc-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-mc-timer-pill${remainingMs <= 4000 && isPlaying ? " gp-mc-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-mc-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-mc-timer-track" aria-hidden="true">
                <div
                  className="gp-mc-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-mc-runtime-wrap${isReady ? " gp-mc-runtime-hidden" : " gp-mc-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-mc-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-mc-cover">
              <div className="gp-mc-cover-top">
                <div className="gp-mc-top-left">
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
                  <span className="gp-mc-badge-pill">
                    限时 {durationSec}s · 极速手速
                  </span>
                </div>
                <div className="gp-mc-top-right">
                  <button
                    type="button"
                    className="gp-mc-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-mc-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-mc-hero">
                <span className="gp-mc-kicker">财神冲刺 · 手速天花板</span>
                <h1 className="gp-mc-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-mc-sub">
                  {activeActivity.subtitle ??
                    `上滑或连点疯狂数钱 · 满 ${minScore} 分立即抽奖`}
                </p>
              </header>

              <div className="gp-mc-preview-card" aria-hidden="true">
                <img
                  src={assetUrl("/assets/nano-banana/prop-banknote-100.png")}
                  alt=""
                  className="gp-mc-preview-bill"
                  draggable={false}
                />
                <span className="gp-mc-preview-tag">上滑极速数钞 +10分/张</span>
              </div>

              <footer className="gp-mc-cover-bottom">
                <div className="gp-mc-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-mc-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-lightning" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始狂飙数钱" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-mc-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-mc-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-mc-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>手速榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-mc-dock-btn"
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
                <p>正在核算本局数钱战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
