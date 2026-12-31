import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./tennis-rally.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/tennis-rally-stage-bg.jpg");

export default function TennisRallyPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const { state, shellData, activeActivity, muted, attachStageContainer, setKitTab, toggleMute, startScoreGame } = controller;
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 55;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 30;
  const totalMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalMs;
  const pct = Math.max(0, Math.min(100, (remainingMs / Math.max(1, totalMs)) * 100));
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame activityId={activityId} controller={controller} bgImageUrl={bgImageUrl} stageClassName="gp-tr5-stage" embedded={embedded}>
      {shellData && activeActivity ? (
        <div className="gp-tr5-screen">
          {!isReady ? (
            <header className="gp-tr5-hud" aria-label="霓虹网球战绩">
              <div className="gp-tr5-hud-row">
                <div className="gp-tr5-score-chip">
                  <span className="gp-tr5-score-label">当前得分</span>
                  <strong className="gp-tr5-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-tr5-hud-right">
                  {shellData.combo >= 2 ? (
                    <span className="gp-tr5-pill">{shellData.combo} 连拉</span>
                  ) : (
                    <span className="gp-tr5-pill">目标 {minScore}分</span>
                  )}
                  <span className={`gp-tr5-pill${remainingMs <= 5000 && isPlaying ? " gp-tr5-timer-urgent" : ""}`}>{formatCountdownMs(remainingMs)}</span>
                  <button type="button" className="gp-tr5-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-tr5-timer-track" aria-hidden="true"><div className="gp-tr5-timer-fill" style={{ width: `${pct}%` }} /></div>
            </header>
          ) : null}
          <div className={`gp-tr5-runtime-wrap${isReady ? " gp-tr5-runtime-hidden" : " gp-tr5-runtime-active"}`} aria-hidden={isReady}>
            <div ref={attachStageContainer} data-testid="stage-host" className="gp-tr5-runtime-host" />
          </div>
          {isReady ? (
            <div className="gp-tr5-cover">
              <div className="gp-tr5-cover-top">
                <div className="gp-tr5-top-group">
                  {onBack ? (
                    <button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}>
                      <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
                    </button>
                  ) : null}
                  <span className="gp-tr5-pill">限时 {durationSec}s · 网球60fps</span>
                </div>
                <div className="gp-tr5-top-group">
                  <button type="button" className="gp-tr5-kit-btn" data-testid="kit-trigger" onClick={() => setKitTab("info")}>活动锦囊</button>
                  <button type="button" className="gp-tr5-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <header className="gp-tr5-hero">
                <span className="gp-tr5-kicker">霓虹夜场 · 公开赛对拉</span>
                <h1 className="gp-tr5-title">{formatMainTitle(activeActivity.title)}</h1>
                <p className="gp-tr5-sub">{activeActivity.subtitle}</p>
              </header>
              <footer className="gp-tr5-cover-bottom">
                <span className="gp-tr5-quota" data-testid="quota-pill">
                  满 <strong>{minScore}</strong> 分抽奖 · 今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次
                </span>
                <button type="button" className="gp-tr5-start-btn" data-testid="score-start-btn" disabled={remaining <= 0} onClick={() => void startScoreGame()}>
                  <UiIcon name="ui-tennis-racket" size={18} /><span>{remaining > 0 ? "上场开打" : "今日次数已用完"}</span>
                </button>
                <div className="gp-tr5-dock">
                  <button type="button" className="gp-tr5-dock-btn" data-testid="my-prizes-btn" onClick={() => setKitTab("prizes")}>
                    <UiIcon name="ui-gift-box" size={15} /><span>我的奖品</span>
                  </button>
                  <button type="button" className="gp-tr5-dock-btn" data-testid="leaderboard-btn" onClick={() => setKitTab("leaderboard")}>
                    <UiIcon name="ui-trophy-cup" size={15} /><span>高分榜</span>
                  </button>
                  <button type="button" className="gp-tr5-dock-btn" onClick={() => setKitTab("info")}>
                    <UiIcon name="ui-rules-scroll" size={15} /><span>规则</span>
                  </button>
                </div>
              </footer>
            </div>
          ) : null}
          {isSettling ? (
            <div className="gpf-settling-overlay"><div className="gpf-settling-card"><div className="h5s-spinner" aria-hidden="true" /><p>正在核算本局战绩...</p></div></div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
