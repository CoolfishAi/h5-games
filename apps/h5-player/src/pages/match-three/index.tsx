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
import "./match-three.css";

const DEFAULT_M3_BG = assetUrl("/assets/nano-banana/match-three-stage-bg.jpg");
const PREVIEW_TILES = [
  assetUrl("/assets/nano-banana/tile-m3-1.jpg"),
  assetUrl("/assets/nano-banana/tile-m3-2.jpg"),
  assetUrl("/assets/nano-banana/tile-m3-3.jpg"),
  assetUrl("/assets/nano-banana/tile-m3-4.jpg"),
  assetUrl("/assets/nano-banana/tile-m3-5.jpg"),
] as const;

export default function MatchThreePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_M3_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 75;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 40;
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
      stageClassName="gp-m3-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-m3-screen">
          {!isReady ? (
            <header className="gp-m3-hud" aria-label="消消乐实时战绩">
              <div className="gp-m3-hud-row">
                <div className="gp-m3-score-chip">
                  <span className="gp-m3-score-label">连消得分</span>
                  <strong className="gp-m3-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-m3-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-m3-combo-pill">
                      <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                      <span>{shellData.combo} 连消</span>
                    </span>
                  ) : (
                    <span className="gp-m3-target-pill">目标 {minScore}分</span>
                  )}
                  <span
                    className={`gp-m3-timer-pill${remainingMs <= 10000 && isPlaying ? " gp-m3-timer-urgent" : ""}`}
                  >
                    {formatCountdownMs(remainingMs)}
                  </span>
                  <button
                    type="button"
                    className="gp-m3-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-m3-timer-track" aria-hidden="true">
                <div
                  className="gp-m3-timer-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </header>
          ) : null}

          <div
            className={`gp-m3-runtime-wrap${isReady ? " gp-m3-runtime-hidden" : " gp-m3-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-m3-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-m3-cover">
              <div className="gp-m3-cover-top">
                <div className="gp-m3-top-left">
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
                  <span className="gp-m3-badge-pill">
                    限时 {durationSec}s · 糖果连消
                  </span>
                </div>
                <div className="gp-m3-top-right">
                  <button
                    type="button"
                    className="gp-m3-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-m3-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-m3-hero">
                <span className="gp-m3-kicker">彩虹萌宠乐园 · 极速三消</span>
                <h1 className="gp-m3-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-m3-sub">
                  {activeActivity.subtitle ??
                    `交换萌宠连消赢高分 · 满 ${minScore} 分立即抽奖`}
                </p>
              </header>

              <div className="gp-m3-preview-strip" aria-hidden="true">
                {PREVIEW_TILES.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt=""
                    className="gp-m3-preview-tile"
                    draggable={false}
                  />
                ))}
              </div>

              <footer className="gp-m3-cover-bottom">
                <div className="gp-m3-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-m3-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-sparkle-star" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "开始萌宠消消乐" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-m3-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-m3-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-m3-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>连消榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-m3-dock-btn"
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
                <p>正在核算本局消消乐战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
