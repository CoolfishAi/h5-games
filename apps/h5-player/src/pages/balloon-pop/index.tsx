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
import "./balloon-pop.css";

const DEFAULT_BALLOON_BG = assetUrl("/assets/nano-banana/balloon-pop-stage-bg.jpg");

export default function BalloonPopPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BALLOON_BG);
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
  const isPlaying = state.kind === "playing";
  const isReady = state.kind === "ready";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-bp-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-bp-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-bp-canvas-host"
          />

          {isReady ? (
            <div className="gp-bp-cover">
              <div className="gp-bp-cover-top">
                <div className="gp-bp-top-left">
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
                  <span className="gp-bp-badge-pill">
                    {durationSec}秒 · 霓虹戳气球
                  </span>
                </div>
                <div className="gp-bp-top-right">
                  <button
                    type="button"
                    className="gp-bp-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-bp-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-bp-hero">
                <span className="gp-bp-kicker">霓虹嘉年华 · 连击爆彩屑</span>
                <h1 className="gp-bp-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-bp-sub">
                  {activeActivity.subtitle ??
                    `霓虹 +10、星辉 +25、躲避电流刺球 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-bp-spacer" aria-hidden="true" />

              <footer className="gp-bp-cover-bottom">
                <div className="gp-bp-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-bp-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始戳爆气球" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-bp-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-bp-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-bp-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>爆星榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-bp-dock-btn"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>规则</span>
                  </button>
                </nav>
              </footer>
            </div>
          ) : null}

          {isPlaying ? (
            <>
              <header className="gp-bp-hud" aria-label="戳气球实时计分">
                <div className="gp-bp-hud-row">
                  <div className="gp-bp-score-chip">
                    <span className="gp-bp-score-label">当前得分</span>
                    <strong className="gp-bp-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-bp-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-bp-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连戳</span>
                      </span>
                    ) : (
                      <span className="gp-bp-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-bp-timer-pill${remainingMs <= 5000 ? " gp-bp-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-bp-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-bp-timer-track" aria-hidden="true">
                  <div
                    className="gp-bp-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-bp-hint" aria-hidden="true">
                点击戳破飘起的气球 · 避开电流刺球（支持空格键）
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局戳气球战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
