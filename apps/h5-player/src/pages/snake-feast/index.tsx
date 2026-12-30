import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./snake-feast.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/snake-feast-stage-bg.jpg");

export default function SnakeFeastPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const { state, shellData, activeActivity, muted, attachStageContainer, setKitTab, toggleMute, startScoreGame } = controller;
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 35;
  const totalMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalMs;
  const pct = Math.max(0, Math.min(100, (remainingMs / Math.max(1, totalMs)) * 100));
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame activityId={activityId} controller={controller} bgImageUrl={bgImageUrl} stageClassName="gp-sf-stage" embedded={embedded}>
      {shellData && activeActivity ? (
        <div className="gp-sf-screen">
          {!isReady ? (
            <header className="gp-sf-hud" aria-label="贪吃蛇盛宴战绩">
              <div className="gp-sf-hud-row">
                <div className="gp-sf-score-chip">
                  <span className="gp-sf-score-label">当前得分</span>
                  <strong className="gp-sf-score-val">{shellData.score}</strong>
                </div>
                <div className="gp-sf-hud-right">
                  {shellData.combo >= 2 ? <span className="gp-sf-pill">{shellData.combo} 连击</span> : <span className="gp-sf-pill">目标 {minScore}分</span>}
                  <span className={`gp-sf-pill${remainingMs <= 5000 && isPlaying ? " gp-sf-timer-urgent" : ""}`}>{formatCountdownMs(remainingMs)}</span>
                  <button type="button" className="gp-sf-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <div className="gp-sf-timer-track" aria-hidden="true"><div className="gp-sf-timer-fill" style={{ width: `${pct}%` }} /></div>
            </header>
          ) : null}
          <div className={`gp-sf-runtime-wrap${isReady ? " gp-sf-runtime-hidden" : " gp-sf-runtime-active"}`} aria-hidden={isReady}>
            <div ref={attachStageContainer} data-testid="stage-host" className="gp-sf-runtime-host" />
          </div>
          {isReady ? (
            <div className="gp-sf-cover">
              <div className="gp-sf-cover-top">
                <div className="gp-sf-top-group">
                  {onBack ? (<button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}><ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" /></button>) : null}
                  <span className="gp-sf-pill">限时 {durationSec}s · 霓虹贪吃</span>
                </div>
                <div className="gp-sf-top-group">
                  <button type="button" className="gp-sf-kit-btn" data-testid="kit-trigger" onClick={() => setKitTab("info")}>活动锦囊</button>
                  <button type="button" className="gp-sf-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>
              <header className="gp-sf-hero">
                <span className="gp-sf-kicker">复古街机 · 极速吞吃</span>
                <h1 className="gp-sf-title">{formatMainTitle(activeActivity.title)}</h1>
                <p className="gp-sf-sub">{activeActivity.subtitle}</p>
              </header>
              <footer className="gp-sf-cover-bottom">
                <span className="gp-sf-quota" data-testid="quota-pill">满 <strong>{minScore}</strong> 分抽奖 · 今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次</span>
                <button type="button" className="gp-sf-start-btn" data-testid="score-start-btn" disabled={remaining <= 0} onClick={() => void startScoreGame()}>
                  <UiIcon name="ui-sparkle-star" size={18} /><span>{remaining > 0 ? "开始贪吃蛇" : "今日次数已用完"}</span>
                </button>
                <div className="gp-sf-dock">
                  <button type="button" className="gp-sf-dock-btn" data-testid="my-prizes-btn" onClick={() => setKitTab("prizes")}><UiIcon name="ui-gift-box" size={15} /><span>我的奖品</span></button>
                  <button type="button" className="gp-sf-dock-btn" data-testid="leaderboard-btn" onClick={() => setKitTab("leaderboard")}><UiIcon name="ui-trophy-cup" size={15} /><span>高分榜</span></button>
                  <button type="button" className="gp-sf-dock-btn" onClick={() => setKitTab("info")}><UiIcon name="ui-rules-scroll" size={15} /><span>规则</span></button>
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
