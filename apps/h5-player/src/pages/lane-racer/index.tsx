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
import "./lane-racer.css";

const DEFAULT_RACER_BG = assetUrl("/assets/nano-banana/lane-racer-stage-bg.jpg");

export default function LaneRacerPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_RACER_BG);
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
      stageClassName="gp-rc-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-rc-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-rc-canvas-host"
          />

          {isReady ? (
            <div className="gp-rc-cover">
              <div className="gp-rc-cover-top">
                <div className="gp-rc-top-left">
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
                  <span className="gp-rc-badge-pill">
                    {durationSec}秒 · 三车道竞速
                  </span>
                </div>
                <div className="gp-rc-top-right">
                  <button
                    type="button"
                    className="gp-rc-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-rc-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-rc-hero">
                <span className="gp-rc-kicker">午夜霓虹 · 极速变道</span>
                <h1 className="gp-rc-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-rc-sub">
                  {activeActivity.subtitle ??
                    `金币 +15、氮气 +30、躲避路障 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-rc-spacer" aria-hidden="true" />

              <footer className="gp-rc-cover-bottom">
                <div className="gp-rc-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-rc-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name="ui-lightning"
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "踩下油门开始飙车" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-rc-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-rc-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-rc-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>车神榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-rc-dock-btn"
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
              <header className="gp-rc-hud" aria-label="飙车实时计分">
                <div className="gp-rc-hud-row">
                  <div className="gp-rc-score-chip">
                    <span className="gp-rc-score-label">极速得分</span>
                    <strong className="gp-rc-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-rc-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-rc-combo-pill">
                        <UiIcon
                          name="ui-fire-combo"
                          size={14}
                          className="h5p-ui-icon-inline"
                        />
                        <span>{shellData.combo} 连收</span>
                      </span>
                    ) : (
                      <span className="gp-rc-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-rc-timer-pill${remainingMs <= 5000 ? " gp-rc-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-rc-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-rc-timer-track" aria-hidden="true">
                  <div
                    className="gp-rc-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-rc-hint" aria-hidden="true">
                点击车道、左右滑动或按方向键变道，收集金币与氮气
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局飙车战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
