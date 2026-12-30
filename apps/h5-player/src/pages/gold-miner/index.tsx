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
import "./gold-miner.css";

const DEFAULT_MINER_BG = assetUrl("/assets/nano-banana/gold-miner-stage-bg.jpg");

export default function GoldMinerPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_MINER_BG);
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
      stageClassName="gp-gm-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-gm-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-gm-canvas-host"
          />

          {isReady ? (
            <div className="gp-gm-cover">
              <div className="gp-gm-cover-top">
                <div className="gp-gm-top-left">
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
                  <span className="gp-gm-badge-pill">
                    {durationSec}秒 · 摆钩淘金
                  </span>
                </div>
                <div className="gp-gm-top-right">
                  <button
                    type="button"
                    className="gp-gm-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-gm-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-gm-hero">
                <span className="gp-gm-kicker">琥珀金矿 · 深井抓宝</span>
                <h1 className="gp-gm-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-gm-sub">
                  {activeActivity.subtitle ??
                    `金块 +20、蓝钻 +45、避开 TNT · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-gm-spacer" aria-hidden="true" />

              <footer className="gp-gm-cover-bottom">
                <div className="gp-gm-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-gm-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "下钩开始淘金" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-gm-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-gm-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-gm-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>矿王榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-gm-dock-btn"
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
              <header className="gp-gm-hud" aria-label="淘金实时计分">
                <div className="gp-gm-hud-row">
                  <div className="gp-gm-score-chip">
                    <span className="gp-gm-score-label">淘金得分</span>
                    <strong className="gp-gm-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-gm-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-gm-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连挖</span>
                      </span>
                    ) : (
                      <span className="gp-gm-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-gm-timer-pill${remainingMs <= 5000 ? " gp-gm-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-gm-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-gm-timer-track" aria-hidden="true">
                  <div
                    className="gp-gm-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-gm-hint" aria-hidden="true">
                点击屏幕或按空格键释放抓钩 · 瞄准蓝钻与金块，避开 TNT
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局淘金战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
