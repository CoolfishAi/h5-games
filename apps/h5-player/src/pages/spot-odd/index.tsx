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
import "./spot-odd.css";

const DEFAULT_SO_BG = assetUrl("/assets/nano-banana/spot-odd-stage-bg.jpg");

export default function SpotOddPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_SO_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 45;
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
      stageClassName="gp-so-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-so-screen">
          {isPlaying ? (
            <header className="gp-so-hud" aria-label="火眼金睛找不同实时计分">
              <div className="gp-so-hud-row">
                <div className="gp-so-score-chip">
                  <span className="gp-so-score-label">眼力得分</span>
                  <strong className="gp-so-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-so-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-so-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连击</span>
                    </span>
                  ) : (
                    <span className="gp-so-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-so-timer-pill${remainingMs <= 5000 ? " gp-so-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-so-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-so-timer-track" aria-hidden="true">
                <div
                  className="gp-so-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-so-runtime-wrap${isReady ? " gp-so-runtime-hidden" : ""}`}
            aria-hidden={isReady ? "true" : undefined}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-so-stage-host"
            />
          </div>

          {isReady ? (
            <div className="gp-so-cover">
              <div className="gp-so-cover-top">
                <div className="gp-so-top-left">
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
                  <span className="gp-so-badge-pill">
                    {durationSec}秒 · 3×3→5×5 眼力闯关
                  </span>
                </div>
                <div className="gp-so-top-right">
                  <button
                    type="button"
                    className="gp-so-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-so-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-so-hero">
                <span className="gp-so-kicker">波普竞技场 · 极限眼力大比拼</span>
                <h1 className="gp-so-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-so-sub">
                  {activeActivity.subtitle ??
                    `锁定异类 +15、3连击 +5 · 满 ${minScore} 分解锁抽奖`}
                </p>
              </header>

              <div className="gp-so-preview-grid" aria-hidden="true">
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-3.jpg")}
                  alt=""
                  className="gp-so-preview-tile"
                />
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-3.jpg")}
                  alt=""
                  className="gp-so-preview-tile"
                />
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-6.jpg")}
                  alt=""
                  className="gp-so-preview-tile gp-so-preview-odd"
                />
                <img
                  src={assetUrl("/assets/nano-banana/tile-m3-3.jpg")}
                  alt=""
                  className="gp-so-preview-tile"
                />
              </div>

              <footer className="gp-so-cover-bottom">
                <div className="gp-so-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-so-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-fire-combo" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开启眼力挑战" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-so-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-so-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-so-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>眼力榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-so-dock-btn"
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
                <p>正在核算本局找不同战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
