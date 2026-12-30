import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./redpacket-rain.css";

const DEFAULT_REDPACKET_BG = "/assets/nano-banana/redpacket-rain-bg.jpg";

export default function RedPacketRainPage(props: GamePageProps) {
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
    DEFAULT_REDPACKET_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 15;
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
      stageClassName="gp-rp-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-rp-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-rp-canvas-host"
          />

          {isReady ? (
            <div className="gp-rp-cover">
              <div className="gp-rp-cover-top">
                <div className="gp-rp-top-left">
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
                  <span className="gp-rp-duration-pill">
                    {durationSec}秒手速挑战
                  </span>
                </div>

                <div className="gp-rp-top-right">
                  <button
                    type="button"
                    className="gp-rp-silk-bag"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="redpacket" size={15} className="h5p-ui-icon-inline" />
                    <span>活动锦囊</span>
                  </button>
                  <button
                    type="button"
                    className="gp-rp-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-rp-hero">
                <span className="gp-rp-kicker">新春财神派礼 · 60fps 接物</span>
                <h1 className="gp-rp-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-rp-subtitle">
                  {activeActivity.subtitle ??
                    `左右拖动聚宝袋接红包躲炸弹 · 满${minScore}分抽大奖`}
                </p>
              </header>

              <div className="gp-rp-sky-spacer" aria-hidden="true" />

              <div className="gp-rp-cover-bottom">
                <div className="gp-rp-goal-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-rp-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <span className="gp-rp-start-sheen" aria-hidden="true" />
                  <span>
                    {remaining > 0 ? (
                      <>
                        <UiIcon name="redpacket" size={20} className="h5p-ui-icon-inline" />
                        <span>开始接红包</span>
                      </>
                    ) : (
                      "今日次数已用完"
                    )}
                  </span>
                </button>

                <div className="gp-rp-mini-links">
                  <button
                    type="button"
                    className="gp-rp-mini-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-rp-mini-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>高分榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-rp-mini-btn"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>规则</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {isPlaying ? (
            <header className="gp-rp-hud" aria-label="游戏实时计分">
              <div className="gp-rp-hud-row">
                <div className="gp-rp-player-chip">
                  <span className="gp-rp-avatar" aria-hidden="true">
                    <UiIcon name="redpacket" size={22} />
                  </span>
                  <div className="gp-rp-score-meta">
                    <span className="gp-rp-player-name">
                      {shellData.init.participant.displayName}
                    </span>
                    <span className="gp-rp-score-num">
                      {shellData.score}
                      <small> 分</small>
                    </span>
                  </div>
                </div>

                <div className="gp-rp-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-rp-combo-tag">
                      <UiIcon name="ui-fire-combo" size={15} className="h5p-ui-icon-inline" />
                      {shellData.combo}连击
                    </span>
                  ) : (
                    <span className="gp-rp-target-tag">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-rp-timer-num${remainingMs <= 5000 ? " gp-rp-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-rp-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <div className="gp-rp-timer-track" aria-hidden="true">
                <div
                  className={`gp-rp-timer-fill${remainingMs <= 5000 ? " gp-rp-timer-fill-urgent" : ""}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局红包战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
