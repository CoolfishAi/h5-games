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
import "./brick-breaker.css";

const DEFAULT_BRICK_BG = assetUrl("/assets/nano-banana/brick-breaker-stage-bg.jpg");

export default function BrickBreakerPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BRICK_BG);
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
      stageClassName="gp-bb-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-bb-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-bb-canvas-host"
          />

          {isReady ? (
            <div className="gp-bb-cover">
              <div className="gp-bb-cover-top">
                <div className="gp-bb-top-left">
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
                  <span className="gp-bb-badge-pill">
                    {durationSec}秒 · 霓虹弹射
                  </span>
                </div>
                <div className="gp-bb-top-right">
                  <button
                    type="button"
                    className="gp-bb-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-bb-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-bb-hero">
                <span className="gp-bb-kicker">街机霓虹 · 清场暴击</span>
                <h1 className="gp-bb-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-bb-sub">
                  {activeActivity.subtitle ??
                    `普通砖 +10、金砖 +25、清场 +40 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-bb-spacer" aria-hidden="true" />

              <footer className="gp-bb-cover-bottom">
                <div className="gp-bb-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-bb-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name="ui-sparkle-star"
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "发射能量球开始挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-bb-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-bb-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-bb-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>弹射榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-bb-dock-btn"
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
              <header className="gp-bb-hud" aria-label="打砖块实时计分">
                <div className="gp-bb-hud-row">
                  <div className="gp-bb-score-chip">
                    <span className="gp-bb-score-label">霓虹得分</span>
                    <strong className="gp-bb-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-bb-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-bb-combo-pill">
                        <UiIcon
                          name="ui-fire-combo"
                          size={14}
                          className="h5p-ui-icon-inline"
                        />
                        <span>{shellData.combo} 连击</span>
                      </span>
                    ) : (
                      <span className="gp-bb-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-bb-timer-pill${remainingMs <= 5000 ? " gp-bb-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-bb-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-bb-timer-track" aria-hidden="true">
                  <div
                    className="gp-bb-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-bb-hint" aria-hidden="true">
                拖动屏幕或按左右方向键移动挡板，击碎金砖拿高分
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局打砖块战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
