import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./ice-hockey.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/ice-hockey-stage-bg.jpg");

export default function IceHockeyPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const { state, shellData, activeActivity, muted, attachStageContainer, setKitTab, toggleMute, startScoreGame } = controller;
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 50;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 30;
  const totalMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalMs;
  const pct = Math.max(0, Math.min(100, (remainingMs / Math.max(1, totalMs)) * 100));
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame activityId={activityId} controller={controller} bgImageUrl={bgImageUrl} stageClassName="gp-ih-stage" embedded={embedded}>
      {shellData && activeActivity ? (
        <div className="gp-ih-screen">
          {!isReady ? (
            <header className="gp-ih-hud" aria-label="桌面冰球战绩">
              <div className="gp-ih-hud-row">
                <div className="gp-ih-score-chip">
                  <span className="gp-ih-score-label">当前得分</span>
                  <strong className="gp-ih-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-ih-hud-right">
                  {shellData.combo >= 2 ? <span className="gp-ih-pill">{shellData.combo} 连击</span> : <span className="gp-ih-pill">目标 {minScore}分</span>}
                  <span className={`gp-ih-pill${remainingMs <= 5000 && isPlaying ? " gp-ih-timer-urgent" : ""}`}>{formatCountdownMs(remainingMs)}</span>
                  <button type="button" className="gp-ih-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-ih-timer-track" aria-hidden="true"><div className="gp-ih-timer-fill" style={{ width: `${pct}%` }} /></div>
            </header>
          ) : null}
          <div className={`gp-ih-runtime-wrap${isReady ? " gp-ih-runtime-hidden" : " gp-ih-runtime-active"}`} aria-hidden={isReady}>
            <div ref={attachStageContainer} data-testid="stage-host" className="gp-ih-runtime-host" />
          </div>
          {isReady ? (
            <div className="gp-ih-cover">
              <div className="gp-ih-cover-top">
                <div className="gp-ih-top-group">
                  {onBack ? (<button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}><ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" /></button>) : null}
                  <span className="gp-ih-pill">限时 {durationSec}s · 极速攻防</span>
                </div>
                <div className="gp-ih-top-group">
                  <button type="button" className="gp-ih-kit-btn" data-testid="kit-trigger" onClick={() => setKitTab("info")}>活动锦囊</button>
                  <button type="button" className="gp-ih-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <header className="gp-ih-hero">
                <span className="gp-ih-kicker">凛冬冰场 · 碰撞竞技</span>
                <h1 className="gp-ih-title">{formatMainTitle(activeActivity.title)}</h1>
                <p className="gp-ih-sub">{activeActivity.subtitle}</p>
              </header>
              <footer className="gp-ih-cover-bottom">
                <span className="gp-ih-quota" data-testid="quota-pill">满 <strong>{minScore}</strong> 分抽奖 · 今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次</span>
                <button type="button" className="gp-ih-start-btn" data-testid="score-start-btn" disabled={remaining <= 0} onClick={() => void startScoreGame()}>
                  <UiIcon name="ui-sparkle-star" size={18} /><span>{remaining > 0 ? "开始冰球赛" : "今日次数已用完"}</span>
                </button>
                <div className="gp-ih-dock">
                  <button type="button" className="gp-ih-dock-btn" data-testid="my-prizes-btn" onClick={() => setKitTab("prizes")}><UiIcon name="ui-gift-box" size={15} /><span>我的奖品</span></button>
                  <button type="button" className="gp-ih-dock-btn" data-testid="leaderboard-btn" onClick={() => setKitTab("leaderboard")}><UiIcon name="ui-trophy-cup" size={15} /><span>高分榜</span></button>
                  <button type="button" className="gp-ih-dock-btn" onClick={() => setKitTab("info")}><UiIcon name="ui-rules-scroll" size={15} /><span>规则</span></button>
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
