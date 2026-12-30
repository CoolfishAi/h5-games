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
import "./tower-stack.css";

const DEFAULT_TOWER_BG = assetUrl("/assets/nano-banana/tower-stack-stage-bg.jpg");

export default function TowerStackPage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_TOWER_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 50;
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
      stageClassName="gp-ts-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-ts-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-ts-canvas-host"
          />

          {isReady ? (
            <div className="gp-ts-cover">
              <div className="gp-ts-cover-top">
                <div className="gp-ts-top-left">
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
                  <span className="gp-ts-badge-pill">
                    {durationSec}秒 · 精准叠塔
                  </span>
                </div>
                <div className="gp-ts-top-right">
                  <button
                    type="button"
                    className="gp-ts-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-ts-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-ts-hero">
                <span className="gp-ts-kicker">云端工坊 · 完美暴击</span>
                <h1 className="gp-ts-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-ts-sub">
                  {activeActivity.subtitle ??
                    `普通 +15、完美居中 +30 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-ts-spacer" aria-hidden="true" />

              <footer className="gp-ts-cover-bottom">
                <div className="gp-ts-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-ts-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon
                    name="ui-gift-box"
                    size={20}
                    className="h5p-ui-icon-inline"
                  />
                  <span>{remaining > 0 ? "启动吊臂开始叠礼盒" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-ts-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-ts-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ts-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>叠塔榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-ts-dock-btn"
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
              <header className="gp-ts-hud" aria-label="叠叠乐实时计分">
                <div className="gp-ts-hud-row">
                  <div className="gp-ts-score-chip">
                    <span className="gp-ts-score-label">叠塔得分</span>
                    <strong className="gp-ts-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-ts-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-ts-combo-pill">
                        <UiIcon
                          name="ui-fire-combo"
                          size={14}
                          className="h5p-ui-icon-inline"
                        />
                        <span>{shellData.combo} 连完美</span>
                      </span>
                    ) : (
                      <span className="gp-ts-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-ts-timer-pill${remainingMs <= 5000 ? " gp-ts-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-ts-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-ts-timer-track" aria-hidden="true">
                  <div
                    className="gp-ts-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-ts-hint" aria-hidden="true">
                点击屏幕或按空格键投放礼盒，居中对齐触发完美连击
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局叠叠乐战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
