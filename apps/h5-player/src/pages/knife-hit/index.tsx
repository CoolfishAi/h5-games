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
import "./knife-hit.css";

const DEFAULT_KNIFE_BG = assetUrl("/assets/nano-banana/knife-hit-stage-bg.jpg");

export default function KnifeHitPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_KNIFE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 55;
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
      stageClassName="gp-kh-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-kh-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-kh-canvas-host"
          />

          {isReady ? (
            <div className="gp-kh-cover">
              <div className="gp-kh-cover-top">
                <div className="gp-kh-top-left">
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
                  <span className="gp-kh-badge-pill">
                    {durationSec}秒 · 见缝插针
                  </span>
                </div>
                <div className="gp-kh-top-right">
                  <button
                    type="button"
                    className="gp-kh-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-kh-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-kh-hero">
                <span className="gp-kh-kicker">霓虹靶盘 · 削苹果清盘</span>
                <h1 className="gp-kh-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-kh-sub">
                  {activeActivity.subtitle ??
                    `插刀 +15、削苹果 +30、清盘 +35 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-kh-spacer" aria-hidden="true" />

              <footer className="gp-kh-cover-bottom">
                <div className="gp-kh-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-kh-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-lightning" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "投掷开始挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-kh-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-kh-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-kh-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>飞刀榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-kh-dock-btn"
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
              <header className="gp-kh-hud" aria-label="见缝插针实时计分">
                <div className="gp-kh-hud-row">
                  <div className="gp-kh-score-chip">
                    <span className="gp-kh-score-label">总得分</span>
                    <strong className="gp-kh-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-kh-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-kh-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连插</span>
                      </span>
                    ) : (
                      <span className="gp-kh-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-kh-timer-pill${remainingMs <= 5000 ? " gp-kh-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-kh-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-kh-timer-track" aria-hidden="true">
                  <div
                    className="gp-kh-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-kh-hint" aria-hidden="true">
                点击屏幕或按空格键投出飞刀 · 避开已插飞刀
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局见缝插针战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
