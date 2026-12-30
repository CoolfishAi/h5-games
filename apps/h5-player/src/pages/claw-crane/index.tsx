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
import "./claw-crane.css";

const DEFAULT_CLAW_BG = assetUrl("/assets/nano-banana/claw-crane-stage-bg.jpg");

export default function ClawCranePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_CLAW_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 30;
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
      stageClassName="gp-cc-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-cc-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-cc-canvas-host"
          />

          {isReady ? (
            <div className="gp-cc-cover">
              <div className="gp-cc-cover-top">
                <div className="gp-cc-top-left">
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
                  <span className="gp-cc-badge-pill">
                    {durationSec}秒 · 60fps 抓娃娃
                  </span>
                </div>
                <div className="gp-cc-top-right">
                  <button
                    type="button"
                    className="gp-cc-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-cc-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-cc-hero">
                <span className="gp-cc-kicker">街机萌偶馆 · 精准下爪</span>
                <h1 className="gp-cc-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-cc-sub">
                  {activeActivity.subtitle ??
                    `锦鲤 +30、萌熊 +15、星星 +10 · 满 ${minScore} 分抽潮玩`}
                </p>
              </header>

              <div className="gp-cc-spacer" aria-hidden="true" />

              <footer className="gp-cc-cover-bottom">
                <div className="gp-cc-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-cc-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "投币开始抓娃娃" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-cc-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-cc-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-cc-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>抓娃榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-cc-dock-btn"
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
              <header className="gp-cc-hud" aria-label="娃娃机实时计分">
                <div className="gp-cc-hud-row">
                  <div className="gp-cc-score-chip">
                    <span className="gp-cc-score-label">抓娃得分</span>
                    <strong className="gp-cc-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-cc-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-cc-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连抓</span>
                      </span>
                    ) : (
                      <span className="gp-cc-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-cc-timer-pill${remainingMs <= 5000 ? " gp-cc-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-cc-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-cc-timer-track" aria-hidden="true">
                  <div
                    className="gp-cc-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-cc-drop-hint" aria-hidden="true">
                点击屏幕任意位置 或 按空格键 下爪抓萌偶
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局抓娃娃战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
