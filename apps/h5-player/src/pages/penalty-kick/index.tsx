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
import "./penalty-kick.css";

const DEFAULT_PENALTY_BG = assetUrl("/assets/nano-banana/penalty-kick-stage-bg.jpg");

export default function PenaltyKickPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_PENALTY_BG);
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
      stageClassName="gp-pk-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-pk-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-pk-canvas-host"
          />

          {isReady ? (
            <div className="gp-pk-cover">
              <div className="gp-pk-cover-top">
                <div className="gp-pk-top-left">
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
                  <span className="gp-pk-badge-pill">
                    {durationSec}秒 · 绿茵点球
                  </span>
                </div>
                <div className="gp-pk-top-right">
                  <button
                    type="button"
                    className="gp-pk-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-pk-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-pk-hero">
                <span className="gp-pk-kicker">夜场灯光 · 弧线世界波</span>
                <h1 className="gp-pk-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-pk-sub">
                  {activeActivity.subtitle ??
                    `死角 +30、中路 +20、帽子戏法加成 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-pk-spacer" aria-hidden="true" />

              <footer className="gp-pk-cover-bottom">
                <div className="gp-pk-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-pk-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name={"ui-soccer-ball" as Parameters<typeof UiIcon>[0]["name"]}
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "开球挑战点球" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-pk-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-pk-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-pk-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>金靴榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-pk-dock-btn"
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
              <header className="gp-pk-hud" aria-label="点球大战实时计分">
                <div className="gp-pk-hud-row">
                  <div className="gp-pk-score-chip">
                    <span className="gp-pk-score-label">总得分</span>
                    <strong className="gp-pk-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-pk-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-pk-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连进</span>
                      </span>
                    ) : (
                      <span className="gp-pk-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-pk-timer-pill${remainingMs <= 5000 ? " gp-pk-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-pk-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-pk-timer-track" aria-hidden="true">
                  <div
                    className="gp-pk-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-pk-hint" aria-hidden="true">
                上滑或点击球门左/中/右射门（键盘 A/S/D/空格）
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局点球战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
