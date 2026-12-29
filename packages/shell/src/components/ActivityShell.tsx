import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  EditorPreviewMessageSchema,
  type ActivityId,
  type GameEvent,
  type GameModule,
  type GameRuntime,
  type LeadInfo,
  type LeadSubmittedPrizeRecord,
  type PrizeRecordId,
} from "@h5-games/contract";
import {
  createHostBridge,
  type HostAuthResult,
  type HostBridge,
} from "@h5-games/host-bridge";
import {
  buildParticipantHeaders,
  createGameApiClient,
  isGameApiError,
} from "../api-client.js";
import { formatCountdownMs, formatHostEnvLabel } from "../format.js";
import { ENGINE_REGISTRY, type GameRegistry } from "../registry.js";
import {
  createFreshIdempotencyKey,
  createInitialShellState,
  getShellData,
  getShellMuted,
  shellReducer,
  type ShellState,
} from "../state-machine.js";
import {
  ActivityKitModal,
  type ActivityKitTab,
} from "./ActivityKitModal.js";
import { PrizeResultModal } from "./PrizeResultModal.js";
import { SettledModal } from "./SettledModal.js";
import "../shell.css";

export interface ActivityShellProps {
  readonly activityId: ActivityId;
  readonly registry?: GameRegistry;
  readonly apiBaseUrl?: string;
  readonly hostBridge?: HostBridge;
  readonly onBack?: () => void;
  readonly onSkinChange?: (skin: Readonly<Record<string, string>>) => void;
}

export function ActivityShell(props: ActivityShellProps) {
  const registry = props.registry ?? ENGINE_REGISTRY;
  const hostBridge = useMemo(
    () => props.hostBridge ?? createHostBridge(),
    [props.hostBridge],
  );
  const safeArea = useMemo(() => hostBridge.getSafeArea(), [hostBridge]);

  const [state, dispatch] = useReducer(
    shellReducer,
    props.activityId,
    (id) => createInitialShellState(id, false),
  );
  const [kitTab, setKitTab] = useState<ActivityKitTab | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [oauthRedirectUrl, setOauthRedirectUrl] = useState<string | null>(null);
  const [snapshotMountVersion, setSnapshotMountVersion] = useState(0);
  const [resolvedModule, setResolvedModule] = useState<GameModule | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);
  const authRef = useRef<HostAuthResult | null>(null);
  const stateRef = useRef<ShellState>(state);
  const inFlightActionRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const onSkinChangeRef = useRef(props.onSkinChange);

  stateRef.current = state;
  onSkinChangeRef.current = props.onSkinChange;

  const showToast = useCallback((message: string): void => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const ensureAuth = useCallback(async (): Promise<HostAuthResult> => {
    if (authRef.current) {
      return authRef.current;
    }
    const auth = await hostBridge.authenticate(props.activityId);
    authRef.current = auth;
    return auth;
  }, [hostBridge, props.activityId]);

  const api = useMemo(
    () =>
      createGameApiClient({
        baseUrl: props.apiBaseUrl ?? "",
        getHeaders: async () => {
          const auth = await ensureAuth();
          return buildParticipantHeaders(hostBridge, auth);
        },
      }),
    [props.apiBaseUrl, ensureAuth, hostBridge],
  );

  const loadActivity = useCallback(async (): Promise<void> => {
    inFlightActionRef.current = false;
    setOauthRedirectUrl(null);
    dispatch({ type: "init_start", activityId: props.activityId });

    try {
      const auth = await hostBridge.authenticate(props.activityId);
      authRef.current = auth;

      if (auth.kind === "oauth_redirect") {
        setOauthRedirectUrl(auth.redirectUrl);
        dispatch({
          type: "init_error",
          activityId: props.activityId,
          message: "需要完成宿主授权后方可参与活动",
          code: "UNAUTHORIZED",
        });
        return;
      }

      const initResp = await api.initActivity(props.activityId);
      const engineModule = await registry.resolve(initResp.activity.engineId);
      setResolvedModule(engineModule ?? null);
      dispatch({ type: "init_success", init: initResp });
      onSkinChangeRef.current?.(initResp.activity.skin);

      const shareLink =
        initResp.activity.share.linkUrl ??
        (typeof window !== "undefined" ? window.location.href : "/");
      void hostBridge.configureShare({
        title: initResp.activity.share.title,
        description: initResp.activity.share.description,
        imageUrl: initResp.activity.share.imageUrl,
        linkUrl: shareLink,
      });
    } catch (err) {
      const message = isGameApiError(err)
        ? err.apiError.message
        : err instanceof Error
          ? err.message
          : "活动初始化失败，请稍后重试";
      dispatch({
        type: "init_error",
        activityId: props.activityId,
        message,
        code: isGameApiError(err) ? err.code : undefined,
      });
    }
  }, [api, hostBridge, props.activityId]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const shellData = getShellData(state);
  const muted = getShellMuted(state);
  const activeActivity = shellData?.activity ?? null;
  const activeEngineId = activeActivity?.engineId ?? null;
  const activeModule =
    activeEngineId !== null
      ? (registry.get(activeEngineId) ??
        (resolvedModule?.manifest.engineId === activeEngineId
          ? resolvedModule
          : undefined))
      : undefined;
  const gameMode = activeModule?.manifest.mode ?? null;

  useEffect(() => {
    if (activeEngineId === null || activeModule !== undefined) {
      return;
    }
    let cancelled = false;
    void registry.resolve(activeEngineId).then((mod) => {
      if (!cancelled) {
        setResolvedModule(mod ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeEngineId, activeModule, registry]);

  const handleLotteryDraw = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (current.kind !== "ready" || inFlightActionRef.current) {
      return;
    }
    if (current.data.quota.remainingPlaysToday <= 0) {
      showToast("今日抽奖次数已用完，明天再来试试手气吧");
      runtimeRef.current?.reset();
      return;
    }

    inFlightActionRef.current = true;
    void hostBridge.unlockAudio();

    try {
      const session = await api.createSession(current.data.activity.activityId, {
        hostEnv: hostBridge.env,
      });
      const idempotencyKey = createFreshIdempotencyKey("wheel");
      dispatch({
        type: "draw_started",
        session,
        idempotencyKey,
      });

      const drawResp = await api.draw(current.data.activity.activityId, {
        idempotencyKey,
        sessionId: session.sessionId,
        playToken: session.playToken,
      });

      const targetPrizeId =
        drawResp.outcome.kind === "win"
          ? drawResp.outcome.record.prizeId
          : drawResp.outcome.prizeId;

      dispatch({
        type: "draw_resolved",
        draw: drawResp,
        awaitReveal: true,
      });

      runtimeRef.current?.dispatch({
        kind: "reveal_draw",
        prizeId: targetPrizeId,
        outcome: drawResp.outcome,
      });
    } catch (err) {
      inFlightActionRef.current = false;
      runtimeRef.current?.reset();
      const message = isGameApiError(err)
        ? err.apiError.message
        : err instanceof Error
          ? err.message
          : "抽奖请求失败，请稍后重试";
      dispatch({
        type: "operation_failed",
        message,
        code: isGameApiError(err) ? err.code : undefined,
        recoverable: true,
      });
    }
  }, [api, hostBridge, showToast]);

  const handleScoreGameStart = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (
      (current.kind !== "ready" && current.kind !== "settled") ||
      inFlightActionRef.current
    ) {
      return;
    }
    if (current.data.quota.remainingPlaysToday <= 0) {
      showToast("今日挑战次数已用完，明天再来挑战吧");
      return;
    }

    inFlightActionRef.current = true;
    void hostBridge.unlockAudio();

    try {
      const session = await api.createSession(current.data.activity.activityId, {
        hostEnv: hostBridge.env,
      });
      dispatch({ type: "session_started", session });
      runtimeRef.current?.start();
    } catch (err) {
      const message = isGameApiError(err)
        ? err.apiError.message
        : err instanceof Error
          ? err.message
          : "无法开始游戏，请稍后重试";
      dispatch({
        type: "operation_failed",
        message,
        code: isGameApiError(err) ? err.code : undefined,
        recoverable: true,
      });
    } finally {
      inFlightActionRef.current = false;
    }
  }, [api, hostBridge, showToast]);

  const handleScoreFinish = useCallback(
    async (
      score: number,
      durationMs: number,
      metrics?: Readonly<Record<string, number>>,
    ): Promise<void> => {
      const current = stateRef.current;
      if (current.kind !== "playing") {
        return;
      }
      dispatch({ type: "game_finished", score, durationMs });

      try {
        const result = await api.finishSession(current.session.sessionId, {
          playToken: current.session.playToken,
          score: Math.max(0, Math.round(score)),
          durationMs: Math.max(0, Math.round(durationMs)),
          metrics: metrics ? { ...metrics } : undefined,
        });
        dispatch({ type: "settle_success", result });
      } catch (err) {
        const message = isGameApiError(err)
          ? err.apiError.message
          : err instanceof Error
            ? err.message
            : "成绩结算失败，请重试";
        dispatch({
          type: "operation_failed",
          message,
          code: isGameApiError(err) ? err.code : undefined,
          recoverable: true,
        });
      }
    },
    [api],
  );

  const handlePostGameDraw = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (current.kind !== "settled" || inFlightActionRef.current) {
      return;
    }
    inFlightActionRef.current = true;
    void hostBridge.unlockAudio();

    try {
      const idempotencyKey = createFreshIdempotencyKey("score-draw");
      dispatch({
        type: "draw_started",
        session: current.session,
        idempotencyKey,
      });

      const drawResp = await api.draw(current.data.activity.activityId, {
        idempotencyKey,
        sessionId: current.session.sessionId,
        playToken: current.session.playToken,
      });

      dispatch({
        type: "draw_resolved",
        draw: drawResp,
        awaitReveal: false,
      });
    } catch (err) {
      const message = isGameApiError(err)
        ? err.apiError.message
        : err instanceof Error
          ? err.message
          : "抽奖失败，请稍后重试";
      dispatch({
        type: "operation_failed",
        message,
        code: isGameApiError(err) ? err.code : undefined,
        recoverable: true,
      });
    } finally {
      inFlightActionRef.current = false;
    }
  }, [api, hostBridge]);

  const handleSubmitLead = useCallback(
    async (
      recordId: PrizeRecordId,
      lead: LeadInfo,
    ): Promise<LeadSubmittedPrizeRecord> => {
      const response = await api.submitLead(recordId, { lead });
      return response.record;
    },
    [api],
  );

  const handleGameEvent = useCallback(
    (event: GameEvent): void => {
      switch (event.kind) {
        case "draw_request": {
          void handleLotteryDraw();
          return;
        }
        case "reveal_complete": {
          inFlightActionRef.current = false;
          dispatch({ type: "reveal_completed" });
          return;
        }
        case "score": {
          dispatch({
            type: "game_score",
            score: event.score,
            combo: event.combo ?? 0,
          });
          return;
        }
        case "progress": {
          dispatch({
            type: "game_progress",
            remainingMs: event.remainingMs,
          });
          return;
        }
        case "finish": {
          void handleScoreFinish(event.score, event.durationMs, event.metrics);
          return;
        }
        case "error": {
          inFlightActionRef.current = false;
          dispatch({
            type: "operation_failed",
            message: event.message,
            recoverable: event.recoverable,
          });
          return;
        }
        default: {
          const _exhaustive: never = event;
          return _exhaustive;
        }
      }
    },
    [handleLotteryDraw, handleScoreFinish],
  );

  const gameEventHandlerRef = useRef(handleGameEvent);
  gameEventHandlerRef.current = handleGameEvent;

  // Mount GameModule once per activity/engine combination (or explicit snapshot_replace)
  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container || !activeModule || !activeActivity) {
      return;
    }

    let cancelled = false;
    let mountedRuntime: GameRuntime | null = null;

    const mountResult = activeModule.mount({
      container,
      snapshot: activeActivity,
      hostEnv: hostBridge.env,
      muted: getShellMuted(stateRef.current),
      emit: (event) => {
        if (!cancelled) {
          gameEventHandlerRef.current(event);
        }
      },
    });

    void Promise.resolve(mountResult).then((runtime) => {
      if (cancelled) {
        runtime.destroy();
        return;
      }
      mountedRuntime = runtime;
      runtimeRef.current = runtime;
      const latestData = getShellData(stateRef.current);
      if (latestData) {
        runtime.applySkin(latestData.activity.skin);
      }
      runtime.setMuted(getShellMuted(stateRef.current));
    });

    return () => {
      cancelled = true;
      runtimeRef.current = null;
      mountedRuntime?.destroy();
    };
  }, [
    activeActivity?.activityId,
    activeEngineId,
    activeModule,
    hostBridge.env,
    snapshotMountVersion,
  ]);

  // Push live skin updates to mounted GameRuntime
  useEffect(() => {
    if (activeActivity) {
      runtimeRef.current?.applySkin(activeActivity.skin);
    }
  }, [activeActivity?.skin]);

  // Sync mute state to mounted GameRuntime
  useEffect(() => {
    runtimeRef.current?.setMuted(muted);
  }, [muted]);

  // Listen to EditorPreviewMessage over postMessage for live skin hot-reload
  useEffect(() => {
    const handleMessage = (event: MessageEvent<unknown>): void => {
      const parsed = EditorPreviewMessageSchema.safeParse(event.data);
      if (!parsed.success) {
        return;
      }
      const message = parsed.data;
      const currentData = getShellData(stateRef.current);

      switch (message.type) {
        case "skin_patch": {
          if (
            message.activityId &&
            currentData &&
            message.activityId !== currentData.activity.activityId
          ) {
            return;
          }
          dispatch({ type: "apply_skin_patch", skin: message.skin });
          if (currentData) {
            const mergedSkin = {
              ...currentData.activity.skin,
              ...message.skin,
            };
            runtimeRef.current?.applySkin(mergedSkin);
            onSkinChangeRef.current?.(mergedSkin);
          }
          return;
        }
        case "snapshot_replace": {
          dispatch({ type: "replace_snapshot", snapshot: message.snapshot });
          onSkinChangeRef.current?.(message.snapshot.skin);
          setSnapshotMountVersion((v) => v + 1);
          return;
        }
        case "reset_game": {
          inFlightActionRef.current = false;
          runtimeRef.current?.reset();
          dispatch({ type: "back_to_ready" });
          return;
        }
        default: {
          const _exhaustive: never = message;
          return _exhaustive;
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  const primaryColor = activeActivity?.skin.themePrimary ?? "#D62828";
  const bgTop = activeActivity?.skin.themeBgTop ?? "#660708";
  const bgBottom = activeActivity?.skin.themeBgBottom ?? "#220505";

  const stageStyle: CSSProperties = {
    paddingTop: safeArea.top > 0 ? `${safeArea.top}px` : undefined,
    paddingBottom: safeArea.bottom > 0 ? `${safeArea.bottom}px` : undefined,
    background: `linear-gradient(180deg, ${bgTop} 0%, ${bgBottom} 100%)`,
  };

  return (
    <div className="h5s-shell-outer">
      <div
        className="h5s-phone-stage"
        style={stageStyle}
        data-testid="activity-shell"
        data-shell-state={state.kind}
        data-activity-id={props.activityId}
        data-engine-id={activeEngineId ?? ""}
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
                ←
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
              onClick={() => {
                void hostBridge.unlockAudio();
                dispatch({ type: "toggle_mute" });
              }}
            >
              {muted ? "🔇" : "🔊"}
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
                onClick={() => void loadActivity()}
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
                      style={{ backgroundColor: primaryColor }}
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
                      onClick={() => void handleScoreGameStart()}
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
                    boxShadow: `0 10px 28px ${primaryColor}55`,
                  }}
                  disabled={
                    state.kind !== "ready" ||
                    shellData.quota.remainingPlaysToday <= 0
                  }
                  onClick={() => {
                    void hostBridge.unlockAudio();
                    runtimeRef.current?.start();
                  }}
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
                    🎁 我的奖品
                  </button>
                  <button
                    type="button"
                    className="h5s-link-pill"
                    data-testid="leaderboard-btn"
                    onClick={() => setKitTab("leaderboard")}
                  >
                    🏆 排行榜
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
                  onClick={() => dispatch({ type: "back_to_ready" })}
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
            onDraw={() => void handlePostGameDraw()}
            onReplay={() => {
              runtimeRef.current?.reset();
              void handleScoreGameStart();
            }}
            onClose={() => {
              runtimeRef.current?.reset();
              dispatch({ type: "back_to_ready" });
            }}
          />
        ) : null}

        {/* Prize Result Modal */}
        {state.kind === "prize_result" ? (
          <PrizeResultModal
            draw={state.draw}
            remainingPlaysToday={state.data.quota.remainingPlaysToday}
            onSubmitLead={handleSubmitLead}
            onLeadSubmitted={(record) =>
              dispatch({ type: "lead_submitted", record })
            }
            onOpenMyPrizes={() => {
              if (gameMode === "score") {
                runtimeRef.current?.reset();
              }
              dispatch({ type: "back_to_ready" });
              setKitTab("prizes");
            }}
            onClose={() => {
              if (gameMode === "score") {
                runtimeRef.current?.reset();
              }
              dispatch({ type: "back_to_ready" });
            }}
          />
        ) : null}

        {/* Activity Kit 3-Tab Modal (活动锦囊) */}
        {kitTab !== null && shellData && activeActivity ? (
          <ActivityKitModal
            initialTab={kitTab}
            activity={activeActivity}
            prizeInventory={shellData.prizeInventory}
            api={api}
            onSubmitLead={handleSubmitLead}
            onClose={() => setKitTab(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
