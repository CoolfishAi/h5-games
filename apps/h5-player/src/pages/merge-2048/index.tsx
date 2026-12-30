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
import "./merge-2048.css";

const DEFAULT_2048_BG = assetUrl("/assets/nano-banana/merge-2048-stage-bg.jpg");

export default function Merge2048Page(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_2048_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 80;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 45;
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
      stageClassName="gp-m2-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-m2-screen">
          {!isReady ? (
            <header className="gp-m2-hud" aria-label="2048 实时战绩">
              <div className="gp-m2-hud-row">
                <div className="gp-m2-score-chip">
                  <span className="gp-m2-score-label">合成得分</span>
                  <strong className="gp-m2-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-m2-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-m2-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连合</span>
                    </span>
                  ) : (
                    <span className="gp-m2-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-m2-timer-pill${remainingMs <= 10000 && isPlaying ? " gp-m2-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-m2-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-m2-timer-track" aria-hidden="true">
                <div
                  className="gp-m2-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-m2-runtime-wrap${isReady ? " gp-m2-runtime-hidden" : " gp-m2-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-m2-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-m2-cover">
              <div className="gp-m2-cover-top">
                <div className="gp-m2-top-left">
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
                  <span className="gp-m2-badge-pill">
                    限时 {durationSec}s · 益智合成
                  </span>
                </div>
                <div className="gp-m2-top-right">
                  <button
                    type="button"
                    className="gp-m2-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-m2-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-m2-hero">
                <span className="gp-m2-kicker">数字嘉年华 · 冲刺 256</span>
                <h1 className="gp-m2-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-m2-sub">
                  {activeActivity.subtitle ??
                    `滑动合并数字方块 · 满 ${minScore} 分立即解锁抽奖`}
                </p>
              </header>

              <div className="gp-m2-preview-grid" aria-hidden="true">
                <span className="gp-m2-demo t2">2</span>
                <span className="gp-m2-demo t4">4</span>
                <span className="gp-m2-demo t16">16</span>
                <span className="gp-m2-demo t64">64</span>
                <span className="gp-m2-demo t8">8</span>
                <span className="gp-m2-demo t32">32</span>
                <span className="gp-m2-demo t128">128</span>
                <span className="gp-m2-demo t256">256</span>
              </div>

              <footer className="gp-m2-cover-bottom">
                <div className="gp-m2-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-m2-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始 2048 挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-m2-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-m2-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-m2-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>脑力榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-m2-dock-btn"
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
                <p>正在核算本局合成战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
