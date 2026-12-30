import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./emoji-equation.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/emoji-equation-stage-bg.jpg");

export default function EmojiEquationPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const { state, shellData, activeActivity, muted, attachStageContainer, setKitTab, toggleMute, startScoreGame } = controller;
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 60;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 30;
  const totalMs = durationSec * 1000;
  const remainingMs = shellData?.remainingMs ?? totalMs;
  const pct = Math.max(0, Math.min(100, (remainingMs / Math.max(1, totalMs)) * 100));
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame activityId={activityId} controller={controller} bgImageUrl={bgImageUrl} stageClassName="gp-ee-stage" embedded={embedded}>
      {shellData && activeActivity ? (
        <div className="gp-ee-screen">
          {!isReady ? (
            <header className="gp-ee-hud" aria-label="符号速算王战绩">
              <div className="gp-ee-hud-row">
                <div className="gp-ee-score-chip"><span className="gp-ee-score-label">当前得分</span><strong className="gp-ee-score-val">{shellData.score}</strong></div>
                <div className="gp-ee-hud-right">
                  {shellData.combo >= 2 ? <span className="gp-ee-pill">{shellData.combo} 连击</span> : <span className="gp-ee-pill">目标 {minScore}分</span>}
                  <span className={`gp-ee-pill${remainingMs <= 5000 && isPlaying ? " gp-ee-timer-urgent" : ""}`}>{formatCountdownMs(remainingMs)}</span>
                  <button type="button" className="gp-ee-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}><UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} /></button>
                </div>
              </div>
              <div className="gp-ee-timer-track" aria-hidden="true"><div className="gp-ee-timer-fill" style={{ width: `${pct}%` }} /></div>
            </header>
          ) : null}
          <div className={`gp-ee-runtime-wrap${isReady ? " gp-ee-runtime-hidden" : " gp-ee-runtime-active"}`} aria-hidden={isReady}>
            <div ref={attachStageContainer} data-testid="stage-host" className="gp-ee-runtime-host" />
          </div>
          {isReady ? (
            <div className="gp-ee-cover">
              <div className="gp-ee-cover-top">
                <div className="gp-ee-top-group">
                  {onBack ? (<button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}><ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" /></button>) : null}
                  <span className="gp-ee-pill">限时 {durationSec}s · 趣味口算</span>
                </div>
                <div className="gp-ee-top-group">
                  <button type="button" className="gp-ee-kit-btn" data-testid="kit-trigger" onClick={() => setKitTab("info")}>活动锦囊</button>
                  <button type="button" className="gp-ee-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}><UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} /></button>
                </div>
              </div>
              <header className="gp-ee-hero">
                <span className="gp-ee-kicker">脑洞学院 · 图形推理</span>
                <h1 className="gp-ee-title">{formatMainTitle(activeActivity.title)}</h1>
                <p className="gp-ee-sub">{activeActivity.subtitle}</p>
              </header>
              <footer className="gp-ee-cover-bottom">
                <span className="gp-ee-quota" data-testid="quota-pill">满 <strong>{minScore}</strong> 分抽奖 · 今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次</span>
                <button type="button" className="gp-ee-start-btn" data-testid="score-start-btn" disabled={remaining <= 0} onClick={() => void startScoreGame()}><UiIcon name="ui-sparkle-star" size={18} /><span>{remaining > 0 ? "开始答题" : "今日次数已用完"}</span></button>
                <div className="gp-ee-dock">
                  <button type="button" className="gp-ee-dock-btn" data-testid="my-prizes-btn" onClick={() => setKitTab("prizes")}><UiIcon name="ui-gift-box" size={15} /><span>我的奖品</span></button>
                  <button type="button" className="gp-ee-dock-btn" data-testid="leaderboard-btn" onClick={() => setKitTab("leaderboard")}><UiIcon name="ui-trophy-cup" size={15} /><span>高分榜</span></button>
                  <button type="button" className="gp-ee-dock-btn" onClick={() => setKitTab("info")}><UiIcon name="ui-rules-scroll" size={15} /><span>规则</span></button>
                </div>
              </footer>
            </div>
          ) : null}
          {isSettling ? (<div className="gpf-settling-overlay"><div className="gpf-settling-card"><div className="h5s-spinner" aria-hidden="true" /><p>正在核算本局战绩...</p></div></div>) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
