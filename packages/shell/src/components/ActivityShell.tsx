import type { CSSProperties } from "react";
import { ChevronLeft, Gift, Trophy, Volume2, VolumeX } from "lucide-react";
import type { ActivityId } from "@h5-games/contract";
import type { HostBridge } from "@h5-games/host-bridge";
import { formatCountdownMs, formatHostEnvLabel } from "../format.js";
import type { GameRegistry } from "../registry.js";
import { useActivityController } from "../use-activity-controller.js";
import { ActivityKitModal } from "./ActivityKitModal.js";
import { PrizeResultModal } from "./PrizeResultModal.js";
import { SettledModal } from "./SettledModal.js";

export interface ActivityShellProps {
  readonly activityId: ActivityId;
  readonly registry?: GameRegistry;
  readonly apiBaseUrl?: string;
  readonly hostBridge?: HostBridge;
  readonly onBack?: () => void;
  readonly onSkinChange?: (skin: Readonly<Record<string, string>>) => void;
}

function toSafeCssUrl(url: string): string {
  const escaped = url.replace(/["'()\\\r\n]/g, (ch) => encodeURIComponent(ch));
  return `url("${escaped}")`;
}

export function ActivityShell(props: ActivityShellProps) {
  const controller = useActivityController({
    activityId: props.activityId,
    registry: props.registry,
    apiBaseUrl: props.apiBaseUrl,
    hostBridge: props.hostBridge,
    onSkinChange: props.onSkinChange,
  });

  const {
    state,
    shellData,
    activeActivity,
    activeModule,
    gameMode,
    muted,
    safeArea,
    hostBridge,
    api,
    stageContainerRef,
    kitTab,
    setKitTab,
    toastMessage,
    oauthRedirectUrl,
    reload,
    toggleMute,
    startLotteryDraw,
    startScoreGame,
    postGameDraw,
    submitLead,
    onLeadSubmitted,
    resetToReady,
    closeResultAndOpenPrizes,
  } = controller;

  const activeEngineId = activeActivity?.engineId ?? "";
  const accentPrimary = activeActivity?.skin.themePrimary ?? "#D62828";
  const bgTop = activeActivity?.skin.themeBgTop ?? "#660708";
  const bgBottom = activeActivity?.skin.themeBgBottom ?? "#220505";
  const bgImage = activeActivity?.skin.bgImage?.trim() ?? "";

  const stageStyle: CSSProperties = {
    paddingTop: safeArea.top > 0 ? `${safeArea.top}px` : undefined,
    paddingBottom: safeArea.bottom > 0 ? `${safeArea.bottom}px` : undefined,
    ...(bgImage.length > 0
      ? {
          backgroundColor: bgBottom,
          backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.36) 0%, rgba(15, 23, 42, 0.62) 100%), ${toSafeCssUrl(bgImage)}`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : {
          background: `linear-gradient(180deg, ${bgTop} 0%, ${bgBottom} 100%)`,
        }),
  };

  return (
    <div className="h5s-shell-outer">
      <div
        className="h5s-phone-stage"
        style={stageStyle}
        data-testid="activity-shell"
        data-shell-state={state.kind}
        data-activity-id={props.activityId}
        data-engine-id={activeEngineId}
      >
        {/* Top Floating Marketing Header */}
        <header className="h5s-header">
          <div className="h5s-header-left">
            {props.onBack ? (
              <button
                type="button"
                className="h5s-icon-btn"
                aria-label="返回活动广场"
                onClick={props.onBack}
              >
                <ChevronLeft size={18} strokeWidth={2.4} />
              </button>
            ) : null}
            <span className="h5s-host-badge">
              {formatHostEnvLabel(hostBridge.env)}
            </span>
            {shellData ? (
              <span className="h5s-quota-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {shellData.quota.remainingPlaysToday}/
                  {shellData.quota.maxPlaysPerDay}
                </strong>{" "}
                次
              </span>
            ) : null}
          </div>

          <div className="h5s-header-right">
            <button
              type="button"
              className="h5s-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              title={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              {muted ? <VolumeX size={18} strokeWidth={2.1} /> : <Volume2 size={18} strokeWidth={2.1} />}
            </button>
            {shellData ? (
              <button
                type="button"
                className="h5s-kit-trigger"
                data-testid="kit-trigger"
                onClick={() => setKitTab("info")}
              >
                活动锦囊
              </button>
            ) : null}
          </div>
        </header>

        {/* Loading View */}
        {state.kind === "loading" ? (
          <div className="h5s-center-panel">
            <div className="h5s-spinner" aria-hidden="true" />
            <p className="h5s-center-text">正在加载活动现场...</p>
          </div>
        ) : null}

        {/* Unrecoverable Error View */}
        {state.kind === "error" && state.previousData === null ? (
          <div className="h5s-center-panel">
            <div className="h5s-error-icon" aria-hidden="true">
              !
            </div>
            <h3 className="h5s-center-title">活动加载受阻</h3>
            <p className="h5s-center-text">{state.message}</p>
            {oauthRedirectUrl ? (
              <a
                className="h5s-btn h5s-btn-gold"
                href={oauthRedirectUrl}
                rel="noreferrer"
              >
                前往授权登录
              </a>
            ) : (
              <button
                type="button"
                className="h5s-btn h5s-btn-gold"
                onClick={() => void reload()}
              >
                重新加载
              </button>
            )}
          </div>
        ) : null}

        {/* Active Activity Content */}
        {shellData && activeActivity ? (
          <div className="h5s-stage-body">
            {/* Title Hero (Lottery mode shows prominent banner; Score mode shows compact HUD) */}
            {gameMode === "lottery" ? (
              <div className="h5s-hero-banner">
                <h1 className="h5s-hero-title">{activeActivity.title}</h1>
                {activeActivity.subtitle ? (
                  <p className="h5s-hero-subtitle">{activeActivity.subtitle}</p>
                ) : null}
              </div>
            ) : (
              <div className="h5s-score-hud">
                <div className="h5s-hud-metric">
                  <span className="h5s-hud-label">当前得分</span>
                  <span className="h5s-hud-value">{shellData.score}</span>
                </div>
                <div className="h5s-hud-center-title">
                  <span className="h5s-hud-title-text">
                    {activeActivity.title}
                  </span>
                  {activeActivity.rules.minScoreToDraw !== undefined ? (
                    <span className="h5s-hud-target">
                      满 {activeActivity.rules.minScoreToDraw} 分可抽奖
                    </span>
                  ) : null}
                </div>
                <div className="h5s-hud-metric h5s-hud-metric-right">
                  <span className="h5s-hud-label">倒计时</span>
                  <span
                    className={`h5s-hud-value${shellData.remainingMs <= 5000 && state.kind === "playing" ? " h5s-hud-urgent" : ""}`}
                  >
                    {formatCountdownMs(shellData.remainingMs)}
                  </span>
                </div>
              </div>
            )}

            {/* Game Canvas Stage */}
            <div className="h5s-canvas-frame">
              {!activeModule ? (
                <div className="h5s-center-panel">
                  <p className="h5s-center-text">
                    未找到已注册的游戏引擎：{activeActivity.engineId}
                  </p>
                </div>
              ) : (
                <div
                  ref={stageContainerRef}
                  data-testid="stage-host"
                  className={`h5s-canvas-host${gameMode === "lottery" ? " h5s-canvas-square" : " h5s-canvas-tall"}`}
                />
              )}

              {/* Score Game Ready Start Overlay */}
              {gameMode === "score" && state.kind === "ready" ? (
                <div className="h5s-score-overlay">
                  <div className="h5s-start-card">
                    <div
                      className="h5s-start-badge"
                      style={{ backgroundColor: accentPrimary }}
                    >
                      限时挑战 · {activeActivity.rules.gameDurationSec ?? 25} 秒
                    </div>
                    <h2 className="h5s-start-title">{activeActivity.title}</h2>
                    {activeActivity.subtitle ? (
                      <p className="h5s-start-subtitle">
                        {activeActivity.subtitle}
                      </p>
                    ) : null}
                    {activeActivity.rules.minScoreToDraw !== undefined ? (
                      <div className="h5s-start-goal">
                        达成 <strong>{activeActivity.rules.minScoreToDraw} 分</strong>{" "}
                        即可参与幸运抽奖
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="h5s-btn h5s-btn-gold h5s-btn-lg h5s-btn-block"
                      data-testid="score-start-btn"
                      disabled={shellData.quota.remainingPlaysToday <= 0}
                      onClick={() => void startScoreGame()}
                    >
                      {shellData.quota.remainingPlaysToday > 0
                        ? "开始挑战"
                        : "今日次数已用完"}
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Settling Overlay */}
              {state.kind === "settling" ? (
                <div className="h5s-score-overlay">
                  <div className="h5s-start-card">
                    <div className="h5s-spinner" aria-hidden="true" />
                    <p className="h5s-start-subtitle">正在核算本局成绩...</p>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Bottom CTA & Quick Links for Lottery Mode */}
            {gameMode === "lottery" ? (
              <div className="h5s-lottery-footer">
                <button
                  type="button"
                  className="h5s-btn h5s-btn-gold h5s-btn-lg h5s-btn-block"
                  data-testid="lottery-draw-btn"
                  style={{
                    boxShadow: `0 10px 28px ${accentPrimary}55`,
                  }}
                  disabled={
                    state.kind !== "ready" ||
                    shellData.quota.remainingPlaysToday <= 0
                  }
                  onClick={() => void startLotteryDraw()}
                >
                  {state.kind === "drawing"
                    ? "幸运旋转中..."
                    : shellData.quota.remainingPlaysToday > 0
                      ? "立即幸运抽奖"
                      : "今日机会已用完"}
                </button>
                <div className="h5s-quick-links">
                  <button
                    type="button"
                    className="h5s-link-pill"
                    data-testid="my-prizes-btn"
                    onClick={() => setKitTab("prizes")}
                  >
                    <Gift size={15} strokeWidth={2.1} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                    我的奖品
                  </button>
                  <button
                    type="button"
                    className="h5s-link-pill"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    <Trophy size={15} strokeWidth={2.1} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                    排行榜
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Toast Notification */}
        {toastMessage ? (
          <div className="h5s-toast" role="status" data-testid="shell-toast">
            {toastMessage}
          </div>
        ) : null}

        {/* Recoverable Operation Error Modal */}
        {state.kind === "error" && state.previousData !== null ? (
          <div
            className="h5s-modal-backdrop"
            role="alertdialog"
            aria-modal="true"
            data-testid="error-modal"
          >
            <div className="h5s-modal-card h5s-error-modal">
              <div className="h5s-result-body">
                <div className="h5s-error-icon" aria-hidden="true">
                  !
                </div>
                <h3 className="h5s-result-title">提示</h3>
                <p className="h5s-result-desc">{state.message}</p>
                <button
                  type="button"
                  className="h5s-btn h5s-btn-primary h5s-btn-block"
                  onClick={resetToReady}
                >
                  我知道了
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Score Settlement Modal */}
        {state.kind === "settled" ? (
          <SettledModal
            result={state.result}
            minScoreToDraw={state.data.activity.rules.minScoreToDraw}
            remainingPlaysToday={state.data.quota.remainingPlaysToday}
            drawing={false}
            onDraw={() => void postGameDraw()}
            onReplay={() => void startScoreGame()}
            onClose={resetToReady}
          />
        ) : null}

        {/* Prize Result Modal */}
        {state.kind === "prize_result" ? (
          <PrizeResultModal
            draw={state.draw}
            remainingPlaysToday={state.data.quota.remainingPlaysToday}
            onSubmitLead={submitLead}
            onLeadSubmitted={onLeadSubmitted}
            onOpenMyPrizes={closeResultAndOpenPrizes}
            onClose={resetToReady}
          />
        ) : null}

        {/* Activity Kit 3-Tab Modal (活动锦囊) */}
        {kitTab !== null && shellData && activeActivity ? (
          <ActivityKitModal
            initialTab={kitTab}
            activity={activeActivity}
            prizeInventory={shellData.prizeInventory}
            api={api}
            onSubmitLead={submitLead}
            onClose={() => setKitTab(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
