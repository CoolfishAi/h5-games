import { formatCountdownMs } from "@h5-games/shell";
import { ChevronLeft } from "lucide-react";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./quiz.css";

const DEFAULT_QUIZ_BG = "/assets/nano-banana/quiz-arena-bg.jpg";

export default function QuizGamePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_QUIZ_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const minScore = activeActivity?.rules.minScoreToDraw ?? 75;
  const durationSec = activeActivity?.rules.gameDurationSec ?? 45;
  const remainingMs = shellData?.remainingMs ?? durationSec * 1000;
  const isReady = state.kind === "ready";
  const isPlaying = state.kind === "playing";
  const isSettling = state.kind === "settling";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-quiz-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-quiz-screen">
          {!isReady ? (
            <header className="gp-quiz-hud" aria-label="竞答实时战况">
              <div className="gp-quiz-hud-score">
                <span className="gp-quiz-hud-label">当前战绩</span>
                <span className="gp-quiz-hud-value">{shellData.score}</span>
              </div>

              <div className="gp-quiz-hud-right">
                <span
                  className={`gp-quiz-countdown${remainingMs <= 10000 && isPlaying ? " gp-quiz-countdown-urgent" : ""}`}
                >
                  {formatCountdownMs(remainingMs)}
                </span>
                <button
                  type="button"
                  className="gp-quiz-icon-btn"
                  data-testid="mute-btn"
                  aria-label={muted ? "开启音效" : "静音"}
                  onClick={toggleMute}
                >
                  <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                </button>
              </div>
            </header>
          ) : null}

          <div
            className={`gp-quiz-runtime-wrap${isReady ? " gp-quiz-runtime-hidden" : " gp-quiz-runtime-active"}`}
            aria-hidden={isReady}
          >
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-quiz-runtime-host"
            />
          </div>

          {isReady ? (
            <div className="gp-quiz-cover">
              <div className="gp-quiz-cover-top">
                <div className="gp-quiz-top-left">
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
                  <span className="gp-quiz-live-pill">
                    <span className="gp-quiz-live-dot" aria-hidden="true" />
                    LIVE 竞答舞台
                  </span>
                </div>

                <div className="gp-quiz-top-pills">
                  <button
                    type="button"
                    className="gp-quiz-pill-btn"
                    data-testid="kit-trigger"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>锦囊</span>
                  </button>
                  <button
                    type="button"
                    className="gp-quiz-icon-btn"
                    data-testid="mute-btn"
                    aria-label={muted ? "开启音效" : "静音"}
                    onClick={toggleMute}
                  >
                    <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
                  </button>
                </div>
              </div>

              <header className="gp-quiz-emblem">
                <span className="gp-quiz-emblem-kicker">
                  {activeActivity.skin["badgeText"]?.trim() || "限时知识闯关"}
                </span>
                <h1 className="gp-quiz-emblem-title">
                  {formatMainTitle(activeActivity.title)}
                </h1>
                <div className="gp-quiz-rules-ribbon">
                  5 题限时竞答 · 满 {minScore} 分解锁幸运抽奖
                </div>
              </header>

              <div className="gp-quiz-spotlight-gap">
                <div className="gp-quiz-stat-cards">
                  <div className="gp-quiz-stat-box">
                    <span className="gp-quiz-stat-num">{durationSec}s</span>
                    <span className="gp-quiz-stat-txt">每局限时</span>
                  </div>
                  <div className="gp-quiz-stat-box" data-testid="quota-pill">
                    <strong
                      className="gp-quiz-stat-num"
                      data-testid="quota-remaining"
                    >
                      {remaining}/{maxPlays}
                    </strong>
                    <span className="gp-quiz-stat-txt">今日剩余</span>
                  </div>
                  <div className="gp-quiz-stat-box">
                    <span className="gp-quiz-stat-num">+连击</span>
                    <span className="gp-quiz-stat-txt">答对加分</span>
                  </div>
                </div>
              </div>

              <div className="gp-quiz-podium-footer">
                <button
                  type="button"
                  className="gp-quiz-start-cta"
                  data-testid="score-start-btn"
                  disabled={remaining <= 0}
                  onClick={() => void startScoreGame()}
                >
                  {remaining > 0 ? (
                    <>
                      <UiIcon name="ui-lightning" size={18} className="h5p-ui-icon-inline" />
                      <span>开始知识闯关</span>
                    </>
                  ) : (
                    "今日挑战次数已用完"
                  )}
                </button>
                <div className="gp-quiz-footer-links">
                  <button
                    type="button"
                    className="gp-quiz-ghost-link"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                    <span>我的奖品</span>
                  </button>
                  <button
                    type="button"
                    className="gp-quiz-ghost-link"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                    <span>排行榜</span>
                  </button>
                  <button
                    type="button"
                    className="gp-quiz-ghost-link"
                    onClick={() => setKitTab("info")}
                  >
                    <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                    <span>活动说明</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {isSettling ? (
            <div className="gpf-settling-overlay">
              <div className="gpf-settling-card">
                <div className="h5s-spinner" aria-hidden="true" />
                <p>正在统计答题战绩...</p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </GamePageFrame>
  );
}
