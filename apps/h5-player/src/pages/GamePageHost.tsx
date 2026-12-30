import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import type { ActivityId } from "@h5-games/contract";
import type { HostBridge } from "@h5-games/host-bridge";
import {
  formatCountdownMs,
  useActivityController,
  type GameRegistry,
} from "@h5-games/shell";
import { GamePageFrame, resolveStageBgUrl } from "./GamePageFrame.js";
import { UiIcon } from "./UiIcon.js";
import {
  REGISTERED_GAME_PAGES,
  getLazyGamePage,
  resolvePageEntry,
} from "./page-registry.js";
import type { GamePageProps } from "./types.js";

export interface GamePageHostProps {
  readonly activityId: ActivityId;
  readonly engineId?: string;
  readonly registry: GameRegistry;
  readonly hostBridge: HostBridge;
  readonly embedded?: boolean;
  readonly onBack?: () => void;
  readonly onSkinChange?: (skin: Readonly<Record<string, string>>) => void;
}

export function FallbackGamePage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const {
    state,
    shellData,
    activeActivity,
    gameMode,
    muted,
    attachStageContainer,
    setKitTab,
    toggleMute,
    startLotteryDraw,
    startScoreGame,
  } = controller;

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, "");
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gpf-fallback-screen">
          <header className="gpf-fallback-header">
            <div className="gpf-fallback-cluster">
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
              <span className="gpf-fallback-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次
              </span>
            </div>

            <div className="gpf-fallback-cluster">
              <button
                type="button"
                className="gpf-back-btn"
                data-testid="mute-btn"
                aria-label={muted ? "开启音效" : "静音"}
                onClick={toggleMute}
              >
                <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
              </button>
              <button
                type="button"
                className="h5s-kit-trigger"
                data-testid="kit-trigger"
                onClick={() => setKitTab("info")}
              >
                活动锦囊
              </button>
            </div>
          </header>

          <div className="gpf-fallback-hero">
            <h1 className="gpf-fallback-title">{activeActivity.title}</h1>
            {activeActivity.subtitle ? (
              <p className="gpf-fallback-sub">{activeActivity.subtitle}</p>
            ) : null}
            {gameMode === "score" && state.kind === "playing" ? (
              <p className="gpf-fallback-sub">
                得分 {shellData.score} · 剩余{" "}
                {formatCountdownMs(shellData.remainingMs)}
              </p>
            ) : null}
          </div>

          <div className="gpf-fallback-stage-wrap">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gpf-fallback-stage-host"
            />
            {gameMode === "score" && state.kind === "ready" ? (
              <div className="h5s-score-overlay">
                <div className="h5s-start-card">
                  <h2 className="h5s-start-title">{activeActivity.title}</h2>
                  <button
                    type="button"
                    className="h5s-btn h5s-btn-gold h5s-btn-lg h5s-btn-block"
                    data-testid="score-start-btn"
                    disabled={remaining <= 0}
                    onClick={() => void startScoreGame()}
                  >
                    {remaining > 0 ? "开始挑战" : "今日次数已用完"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="gpf-fallback-footer">
            {gameMode === "lottery" ? (
              <button
                type="button"
                className="h5s-btn h5s-btn-gold h5s-btn-lg h5s-btn-block"
                data-testid="lottery-draw-btn"
                disabled={state.kind !== "ready" || remaining <= 0}
                onClick={() => void startLotteryDraw()}
              >
                {state.kind === "drawing"
                  ? "抽奖中..."
                  : remaining > 0
                    ? activeActivity.skin["centerButtonText"]?.trim() ||
                      "立即幸运抽奖"
                    : "今日机会已用完"}
              </button>
            ) : null}
            <div className="gpf-fallback-links">
              <button
                type="button"
                className="h5s-link-pill"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="h5s-link-pill"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} className="h5p-ui-icon-inline" />
                <span>排行榜</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </GamePageFrame>
  );
}

export function GamePageHost(props: GamePageHostProps) {
  const controller = useActivityController({
    activityId: props.activityId,
    registry: props.registry,
    hostBridge: props.hostBridge,
    onSkinChange: props.onSkinChange,
  });

  const matchedEntry = resolvePageEntry(REGISTERED_GAME_PAGES, {
    activityId: props.activityId,
    activity: controller.activeActivity,
    engineId: props.engineId,
  });

  if (!matchedEntry) {
    return (
      <FallbackGamePage
        activityId={props.activityId}
        controller={controller}
        embedded={props.embedded}
        onBack={props.onBack}
      />
    );
  }

  const LazyPage = getLazyGamePage(matchedEntry);
  return (
    <Suspense
      fallback={
        <GamePageFrame
          activityId={props.activityId}
          controller={controller}
          bgImageUrl={resolveStageBgUrl(controller.activeActivity?.skin, "")}
          embedded={props.embedded}
        >
          <div className="gpf-state-overlay">
            <div className="h5s-spinner" aria-hidden="true" />
            <p className="gpf-state-text">正在加载专属游戏舞台...</p>
          </div>
        </GamePageFrame>
      }
    >
      <LazyPage
        activityId={props.activityId}
        controller={controller}
        embedded={props.embedded}
        onBack={props.onBack}
      />
    </Suspense>
  );
}
