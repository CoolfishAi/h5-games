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
import "./archery-target.css";

const DEFAULT_AT_BG = assetUrl("/assets/nano-banana/archery-target-stage-bg.jpg");

export default function ArcheryTargetPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_AT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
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
      stageClassName="gp-at-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-at-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-at-canvas-host"
          />

          {isReady ? (
            <div className="gp-at-cover">
              <div className="gp-at-cover-top">
                <div className="gp-at-top-left">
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
                  <span className="gp-at-badge-pill">
                    {durationSec}秒 · 60fps 射靶赛
                  </span>
                </div>
                <div className="gp-at-top-right">
                  <button
                    type="button"
                    className="gp-at-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-at-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-at-hero">
                <span className="gp-at-kicker">森系箭场 · 一箭穿心十环</span>
                <h1 className="gp-at-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-at-sub">
                  {activeActivity.subtitle ??
                    `10环 +30、8环 +20、5环 +10 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-at-spacer" aria-hidden="true" />

              <footer className="gp-at-cover-bottom">
                <div className="gp-at-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-at-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "拉弓开始射靶" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-at-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-at-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-at-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>神箭榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-at-dock-btn"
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
              <header className="gp-at-hud" aria-label="射箭实时计分">
                <div className="gp-at-hud-row">
                  <div className="gp-at-score-chip">
                    <span className="gp-at-score-label">射靶得分</span>
                    <strong className="gp-at-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-at-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-at-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连中</span>
                      </span>
                    ) : (
                      <span className="gp-at-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-at-timer-pill${remainingMs <= 5000 ? " gp-at-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-at-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-at-timer-track" aria-hidden="true">
                  <div
                    className="gp-at-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-at-hint" aria-hidden="true">
                靶心经过准星时点击屏幕或按空格键放箭
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局神箭战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
