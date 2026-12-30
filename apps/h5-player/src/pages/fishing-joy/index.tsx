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
import "./fishing-joy.css";

const DEFAULT_FISHING_BG = assetUrl(
  "/assets/nano-banana/fishing-joy-stage-bg.jpg",
);

export default function FishingJoyPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_FISHING_BG);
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
      stageClassName="gp-fj-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-fj-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-fj-canvas-host"
          />

          {isReady ? (
            <div className="gp-fj-cover">
              <div className="gp-fj-cover-top">
                <div className="gp-fj-top-left">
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
                  <span className="gp-fj-badge-pill">
                    {durationSec}秒 · 泡泡捕鱼
                  </span>
                </div>
                <div className="gp-fj-top-right">
                  <button
                    type="button"
                    className="gp-fj-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-fj-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-fj-hero">
                <span className="gp-fj-kicker">珊瑚海洋馆 · 一网多捕暴击</span>
                <h1 className="gp-fj-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-fj-sub">
                  {activeActivity.subtitle ??
                    `小丑鱼 +10、金锦鲤 +30、避开刺豚 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-fj-spacer" aria-hidden="true" />

              <footer className="gp-fj-cover-bottom">
                <div className="gp-fj-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-fj-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name={"ui-anchor-fish" as Parameters<typeof UiIcon>[0]["name"]}
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "开炮开始捕鱼" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-fj-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-fj-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-fj-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>渔王榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-fj-dock-btn"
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
              <header className="gp-fj-hud" aria-label="捕鱼实时计分">
                <div className="gp-fj-hud-row">
                  <div className="gp-fj-score-chip">
                    <span className="gp-fj-score-label">捕鱼得分</span>
                    <strong className="gp-fj-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-fj-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-fj-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连捕</span>
                      </span>
                    ) : (
                      <span className="gp-fj-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-fj-timer-pill${remainingMs <= 5000 ? " gp-fj-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-fj-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-fj-timer-track" aria-hidden="true">
                  <div
                    className="gp-fj-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-fj-hint" aria-hidden="true">
                点击屏幕发射泡泡渔网 · 一网多捕 +5 加成，避开刺豚（支持空格键）
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局捕鱼战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
