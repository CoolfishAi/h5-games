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
import "./space-shooter.css";

const DEFAULT_SPACE_BG = assetUrl("/assets/nano-banana/space-shooter-stage-bg.jpg");

export default function SpaceShooterPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_SPACE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 55;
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
      stageClassName="gp-ss-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-ss-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-ss-canvas-host"
          />

          {isReady ? (
            <div className="gp-ss-cover">
              <div className="gp-ss-cover-top">
                <div className="gp-ss-top-left">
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
                  <span className="gp-ss-badge-pill">
                    {durationSec}秒 · 星际空战
                  </span>
                </div>
                <div className="gp-ss-top-right">
                  <button
                    type="button"
                    className="gp-ss-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-ss-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-ss-hero">
                <span className="gp-ss-kicker">深空战舰 · 激光连射</span>
                <h1 className="gp-ss-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-ss-sub">
                  {activeActivity.subtitle ??
                    `无人机 +10、黄金母舰 +30 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-ss-spacer" aria-hidden="true" />

              <footer className="gp-ss-cover-bottom">
                <div className="gp-ss-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-ss-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name="ui-rocket-star"
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "起飞迎战黄金母舰" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-ss-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-ss-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ss-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>王牌榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ss-dock-btn"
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
              <header className="gp-ss-hud" aria-label="星际打飞机实时计分">
                <div className="gp-ss-hud-row">
                  <div className="gp-ss-score-chip">
                    <span className="gp-ss-score-label">战舰得分</span>
                    <strong className="gp-ss-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-ss-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-ss-combo-pill">
                        <UiIcon
                          name="ui-fire-combo"
                          size={14}
                          className="h5p-ui-icon-inline"
                        />
                        <span>{shellData.combo} 连击</span>
                      </span>
                    ) : (
                      <span className="gp-ss-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-ss-timer-pill${remainingMs <= 5000 ? " gp-ss-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-ss-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-ss-timer-track" aria-hidden="true">
                  <div
                    className="gp-ss-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-ss-hint" aria-hidden="true">
                拖动战机或按左右方向键走位，自动连射激光击毁敌机
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局星际空战战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
