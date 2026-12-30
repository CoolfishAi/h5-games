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
import "./lucky-guess.css";

const DEFAULT_LUCKY_GUESS_BG = assetUrl(
  "/assets/nano-banana/lucky-guess-stage-bg.jpg",
);

export default function LuckyGuessPage(props: GamePageProps) {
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
    DEFAULT_LUCKY_GUESS_BG,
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
      stageClassName="gp-lg-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-lg-screen">
          {!isReady ? (
            <header className="gp-lg-hud" aria-label="趣味猜大小实时战绩">
              <div className="gp-lg-hud-row">
                <div className="gp-lg-score-chip">
                  <span className="gp-lg-score-label">当前得分</span>
                  <strong className="gp-lg-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-lg-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-lg-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连胜</span>
                    </span>
                  ) : (
                    <span className="gp-lg-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-lg-timer-pill${remainingMs <= 6000 && isPlaying ? " gp-lg-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-lg-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-lg-timer-track" aria-hidden="true">
                <div
                  className="gp-lg-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-lg-runtime-wrap${isReady ? " gp-lg-runtime-hidden" : " gp-lg-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-lg-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-lg-cover">
              <div className="gp-lg-cover-top">
                <div className="gp-lg-top-left">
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
                  <span className="gp-lg-badge-pill">
                    限时 {durationSec}s · 牌桌对决
                  </span>
                </div>
                <div className="gp-lg-top-right">
                  <button
                    type="button"
                    className="gp-lg-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-lg-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-lg-hero">
                <span className="gp-lg-kicker">丝绒金桌 · 幸运翻牌</span>
                <h1 className="gp-lg-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-lg-sub">
                  {activeActivity.subtitle ??
                    `预测暗牌更大还是更小 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-lg-spacer" aria-hidden="true" />

              <footer className="gp-lg-cover-bottom">
                <div className="gp-lg-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-lg-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-playing-card" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始翻牌对决" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-lg-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-lg-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-lg-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>雀神榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-lg-dock-btn"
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
                <p>正在核算本局猜大小战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
