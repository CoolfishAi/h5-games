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
import "./fruit-slice.css";

const DEFAULT_FRUIT_BG = assetUrl("/assets/nano-banana/fruit-slice-stage-bg.jpg");

export default function FruitSlicePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_FRUIT_BG);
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
      stageClassName="gp-fs-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-fs-screen">
          <div
            ref={attachStageContainer}
            data-testid="stage-host"
            className="gp-fs-canvas-host"
          />

          {isReady ? (
            <div className="gp-fs-cover">
              <div className="gp-fs-cover-top">
                <div className="gp-fs-top-left">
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
                  <span className="gp-fs-badge-pill">
                    {durationSec}秒 · 60fps 切鲜果
                  </span>
                </div>
                <div className="gp-fs-top-right">
                  <button
                    type="button"
                    className="gp-fs-kit-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    活动锦囊
                  </button>
                  <button
                    type="button"
                    className="gp-fs-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-fs-hero">
                <span className="gp-fs-kicker">盛夏鲜果吧 · 一刀连切暴击</span>
                <h1 className="gp-fs-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <p className="gp-fs-sub">
                  {activeActivity.subtitle ??
                    `西瓜 +10、金菠萝 +25、躲避炸弹 · 满 ${minScore} 分抽奖`}
                </p>
              </header>

              <div className="gp-fs-spacer" aria-hidden="true" />

              <footer className="gp-fs-cover-bottom">
                <div className="gp-fs-quota-pill" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分解锁抽奖 · 今日剩余{" "}
                  <strong data-testid="quota-remaining">
                    {remaining}/{maxPlays}
                  </strong>{" "}
                  次
                </div>

                <button
                  type="button"
                  className="gp-fs-start-btn"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  <UiIcon name="ui-lightning" size={20} className="h5p-ui-icon-inline" />
                  <span>{remaining > 0 ? "挥刀开始切水果" : "今日次数已用完"}</span>
                </button>

                <nav className="gp-fs-dock" aria-label="快捷入口">
                  <button
                    type="button"
                    className="gp-fs-dock-btn"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-fs-dock-btn"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>刀王榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-fs-dock-btn"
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
              <header className="gp-fs-hud" aria-label="切水果实时计分">
                <div className="gp-fs-hud-row">
                  <div className="gp-fs-score-chip">
                    <span className="gp-fs-score-label">切果得分</span>
                    <strong className="gp-fs-score-val">{shellData.score}</strong>
                  </div>
                  <div className="gp-fs-hud-right">
                    {shellData.combo >= 2 ? (
                      <span className="gp-fs-combo-pill">
                        <UiIcon name="ui-fire-combo" size={14} className="h5p-ui-icon-inline" />
                        <span>{shellData.combo} 连切</span>
                      </span>
                    ) : (
                      <span className="gp-fs-target-pill">目标 {minScore}分</span>
                    )}
                    <span
                      className={`gp-fs-timer-pill${remainingMs <= 5000 ? " gp-fs-timer-urgent" : ""}`}
                    >
                      {formatCountdownMs(remainingMs)}
                    </span>
                    <button
                      type="button"
                      className="gp-fs-icon-btn"
                      data-testid="mute-btn"
                      aria-label={muted ? "开启音效" : "静音"}
                      onClick={toggleMute}
                    >
                      <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                    </button>
                  </div>
                </div>
                <div className="gp-fs-timer-track" aria-hidden="true">
                  <div
                    className="gp-fs-timer-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </header>

              <div className="gp-fs-hint" aria-hidden="true">
                滑动屏幕划出刀光切开鲜果 · 避开炸弹（支持空格键横斩）
              </div>
            </>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在核算本局切水果战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
