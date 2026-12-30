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
import "./jump-hop.css";

const DEFAULT_JH_BG = assetUrl("/assets/nano-banana/jump-hop-stage-bg.jpg");

export default function JumpHopPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_JH_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 45;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 30;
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
      stageClassName="gp-jh-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-jh-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-jh-canvas-host"
          />

          {isReady ? (
            <div className="gp-jh-cover">
              <div className="gp-jh-cover-top">
                <div className="gp-jh-top-left">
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
                  <span className="gp-jh-badge-pill">
                    {durationSec}秒 · 60fps 跳一跳
                  </span>
                </div>
                <div className="gp-jh-top-right">
                  <button
                    type="button"
                    className="gp-jh-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-jh-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-jh-hero">
                <span className="gp-jh-kicker">云端积木岛 · 蓄力精准落心</span>
                <h1 className="gp-jh-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-jh-sub">
                  {activeActivity.subtitle ??
                    `着陆 +15、落心 +30 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-jh-spacer" aria-hidden="true" />

              <footer className="gp-jh-cover-bottom">
                <div className="gp-jh-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-jh-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "起跳开始挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-jh-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-jh-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-jh-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>跃迁榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-jh-dock-btn"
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
              <header className="gp-jh-hud" aria-label="跳一跳实时计分">
                <div className="gp-jh-hud-row">
                  <div className="gp-jh-score-chip">
                    <span className="gp-jh-score-label">跃迁得分</span>
                    <strong className="gp-jh-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-jh-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-jh-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连跳</span>
                      </span>
                    ) : (
                      <span className="gp-jh-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-jh-timer-pill${remainingMs <= 5000 ? " gp-jh-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-jh-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-jh-timer-track" aria-hidden="true">
                  <div
                    className="gp-jh-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-jh-hint" aria-hidden="true">
                长按屏幕（或空格键）蓄力，松手跳向下一礼盒台阶
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局跳一跳战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
