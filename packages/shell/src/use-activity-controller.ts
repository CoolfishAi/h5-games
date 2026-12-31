import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from "react";
import {
  EditorPreviewMessageSchema,
  type ActivityId,
  type ActivityInitResponse,
  type ActivitySnapshot,
  type ApiErrorCode,
  type GameEngineManifest,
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
  type SafeAreaInsets,
} from "@h5-games/host-bridge";
import {
  SIGNED_GUEST_TOKEN_STORAGE_KEY,
  buildParticipantHeaders,
  buildSignedParticipantHeaders,
  createGameApiClient,
  isGameApiError,
  type GameApiClient,
} from "./api-client.js";
import type { ActivityKitTab } from "./components/ActivityKitModal.js";
import { ENGINE_REGISTRY, type GameRegistry } from "./registry.js";
import {
  createFreshIdempotencyKey,
  createInitialShellState,
  getShellData,
  getShellMuted,
  shellReducer,
  type ShellBaseData,
  type ShellState,
} from "./state-machine.js";
import "./shell.css";

export interface UseActivityControllerOptions {
  readonly activityId: ActivityId;
  readonly registry?: GameRegistry;
  readonly apiBaseUrl?: string;
  readonly hostBridge?: HostBridge;
  readonly onSkinChange?: (skin: Readonly<Record<string, string>>) => void;
}

export interface ActivityControllerHandle {
  readonly state: ShellState;
  readonly shellData: ShellBaseData | null;
  readonly activeActivity: ActivitySnapshot | null;
  readonly activeModule: GameModule | undefined;
  readonly gameMode: GameEngineManifest["mode"] | null;
  readonly muted: boolean;
  readonly safeArea: SafeAreaInsets;
  readonly hostBridge: HostBridge;
  readonly api: GameApiClient;
  readonly stageContainerRef: RefObject<HTMLDivElement>;
  readonly attachStageContainer: (node: HTMLDivElement | null) => void;
  readonly runtimeRef: RefObject<GameRuntime>;
  readonly kitTab: ActivityKitTab | null;
  readonly setKitTab: (tab: ActivityKitTab | null) => void;
  readonly toastMessage: string | null;
  readonly oauthRedirectUrl: string | null;
  readonly reload: () => Promise<void>;
  readonly toggleMute: () => void;
  readonly startLotteryDraw: () => Promise<void>;
  readonly startScoreGame: () => Promise<void>;
  readonly postGameDraw: () => Promise<void>;
  readonly submitLead: (
    recordId: PrizeRecordId,
    lead: LeadInfo,
  ) => Promise<LeadSubmittedPrizeRecord>;
  readonly onLeadSubmitted: (record: LeadSubmittedPrizeRecord) => void;
  readonly resetToReady: () => void;
  readonly closeResultAndOpenPrizes: () => void;
}

function readStoredSignedToken(): string | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }
    const stored = window.localStorage.getItem(SIGNED_GUEST_TOKEN_STORAGE_KEY);
    if (stored !== null && stored.startsWith("h5p.")) {
      return stored;
    }
  } catch {
    // Ignore restricted browser storage environments
  }
  return null;
}

function writeStoredSignedToken(token: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SIGNED_GUEST_TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore restricted browser storage environments
  }
}

function clearStoredSignedToken(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SIGNED_GUEST_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted browser storage environments
  }
}

export function resolveStageMountTarget(
  attachedNode: HTMLDivElement | null,
  legacyRefNode: HTMLDivElement | null,
): HTMLDivElement | null {
  return attachedNode ?? legacyRefNode;
}

export function shouldPauseRuntimeForShell(
  stateKind: ShellState["kind"],
  kitTab: ActivityKitTab | null,
): boolean {
  return (
    kitTab !== null ||
    stateKind === "prize_result" ||
    stateKind === "settled" ||
    stateKind === "error"
  );
}

export function shouldAllowLotteryDrawRequest(
  stateKind: ShellState["kind"],
  inFlight: boolean,
  kitTab: ActivityKitTab | null,
): boolean {
  return stateKind === "ready" && !inFlight && kitTab === null;
}

export interface MountStageRuntimeParams {
  readonly container: HTMLDivElement | null;
  readonly activeModule: GameModule | null | undefined;
  readonly activeActivity: ActivitySnapshot | null;
  readonly hostEnv: HostBridge["env"];
  readonly getMuted: () => boolean;
  readonly getLatestSkin: () => Readonly<Record<string, string>> | undefined;
  readonly getPaused?: () => boolean;
  readonly emit: (event: GameEvent) => void;
  readonly onRuntimeMounted: (runtime: GameRuntime) => void;
  readonly onRuntimeCleared: () => void;
}

export function mountStageRuntime(params: MountStageRuntimeParams): () => void {
  const { container, activeModule, activeActivity } = params;
  if (!container || !activeModule || !activeActivity) {
    return () => {};
  }

  let cancelled = false;
  let mountedRuntime: GameRuntime | null = null;

  const mountResult = activeModule.mount({
    container,
    snapshot: activeActivity,
    hostEnv: params.hostEnv,
    muted: params.getMuted(),
    emit: (event) => {
      if (!cancelled) {
        params.emit(event);
      }
    },
  });

  void Promise.resolve(mountResult).then((runtime) => {
    if (cancelled) {
      runtime.destroy();
      return;
    }
    mountedRuntime = runtime;
    params.onRuntimeMounted(runtime);
    const latestSkin = params.getLatestSkin();
    if (latestSkin) {
      runtime.applySkin(latestSkin);
    }
    runtime.setMuted(params.getMuted());
    if (params.getPaused?.()) {
      runtime.pause();
    }
  });

  return () => {
    cancelled = true;
    params.onRuntimeCleared();
    mountedRuntime?.destroy();
  };
}

export interface RunActivityReloadParams {
  readonly activityId: ActivityId;
  readonly isStale: () => boolean;
  readonly authenticate: (activityId: ActivityId) => Promise<HostAuthResult>;
  readonly initActivity: (
    activityId: ActivityId,
  ) => Promise<ActivityInitResponse>;
  readonly refreshGuestToken: (
    guestAuth: Extract<HostAuthResult, { readonly kind: "guest" }>,
  ) => Promise<string | null>;
  readonly resolveEngine: (
    engineId: ActivitySnapshot["engineId"],
  ) => Promise<GameModule | undefined>;
  readonly configureShare: (input: {
    readonly title: string;
    readonly description: string;
    readonly imageUrl: string;
    readonly linkUrl: string;
  }) => Promise<void>;
  readonly currentHref: () => string;
  readonly onStart: () => void;
  readonly onAuthenticated: (auth: HostAuthResult) => void;
  readonly onOAuthRedirect: (redirectUrl: string) => void;
  readonly onSuccess: (
    init: ActivityInitResponse,
    engineModule: GameModule | null,
  ) => void;
  readonly onError: (message: string, code?: ApiErrorCode) => void;
}

export async function runActivityReload(
  params: RunActivityReloadParams,
): Promise<void> {
  params.onStart();

  try {
    const auth = await params.authenticate(params.activityId);
    if (params.isStale()) {
      return;
    }
    params.onAuthenticated(auth);

    if (auth.kind === "oauth_redirect") {
      params.onOAuthRedirect(auth.redirectUrl);
      return;
    }

    let initResp: ActivityInitResponse;
    try {
      initResp = await params.initActivity(params.activityId);
    } catch (err) {
      if (params.isStale()) {
        return;
      }
      if (
        auth.kind === "guest" &&
        isGameApiError(err) &&
        err.code === "UNAUTHORIZED"
      ) {
        await params.refreshGuestToken(auth);
        if (params.isStale()) {
          return;
        }
        initResp = await params.initActivity(params.activityId);
      } else {
        throw err;
      }
    }
    if (params.isStale()) {
      return;
    }
    const engineModule = await params.resolveEngine(initResp.activity.engineId);
    if (params.isStale()) {
      return;
    }
    params.onSuccess(initResp, engineModule ?? null);

    const shareLink = initResp.activity.share.linkUrl ?? params.currentHref();
    void params.configureShare({
      title: initResp.activity.share.title,
      description: initResp.activity.share.description,
      imageUrl: initResp.activity.share.imageUrl,
      linkUrl: shareLink,
    });
  } catch (err) {
    if (params.isStale()) {
      return;
    }
    const message = isGameApiError(err)
      ? err.apiError.message
      : err instanceof Error
        ? err.message
        : "活动初始化失败，请稍后重试";
    params.onError(message, isGameApiError(err) ? err.code : undefined);
  }
}

export function useActivityController(
  options: UseActivityControllerOptions,
): ActivityControllerHandle {
  const { activityId, apiBaseUrl } = options;
  const registry = options.registry ?? ENGINE_REGISTRY;
  const hostBridge = useMemo(
    () => options.hostBridge ?? createHostBridge(),
    [options.hostBridge],
  );
  const safeArea = useMemo(() => hostBridge.getSafeArea(), [hostBridge]);

  const [state, dispatch] = useReducer(
    shellReducer,
    activityId,
    (id) => createInitialShellState(id, false),
  );
  const [kitTab, setKitTab] = useState<ActivityKitTab | null>(null);
  const kitTabRef = useRef<ActivityKitTab | null>(kitTab);
  kitTabRef.current = kitTab;
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [oauthRedirectUrl, setOauthRedirectUrl] = useState<string | null>(null);
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [snapshotMountVersion, setSnapshotMountVersion] = useState(0);
  const [resolvedModule, setResolvedModule] = useState<GameModule | null>(null);

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const runtimeRef = useRef<GameRuntime | null>(null);
  const authRef = useRef<HostAuthResult | null>(null);
  const signedGuestTokenRef = useRef<string | null>(null);
  const pendingGuestTokenRef = useRef<Promise<string | null> | null>(null);
  const stateRef = useRef<ShellState>(state);
  const inFlightActionRef = useRef(false);
  const pendingDrawPromiseRef = useRef<Promise<void> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSkinChangeRef = useRef(options.onSkinChange);
  const reloadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  stateRef.current = state;
  onSkinChangeRef.current = options.onSkinChange;

  const showToast = useCallback((message: string): void => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      globalThis.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = globalThis.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reloadSeqRef.current += 1;
      if (toastTimerRef.current !== null) {
        globalThis.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const ensureAuth = useCallback(async (): Promise<HostAuthResult> => {
    if (authRef.current) {
      return authRef.current;
    }
    const auth = await hostBridge.authenticate(activityId);
    authRef.current = auth;
    return auth;
  }, [hostBridge, activityId]);

  const guestAuthClient = useMemo(
    () =>
      createGameApiClient({
        baseUrl: apiBaseUrl ?? "",
        getHeaders: () => ({}),
      }),
    [apiBaseUrl],
  );

  const ensureSignedGuestToken = useCallback(
    async (
      guestAuth: Extract<HostAuthResult, { readonly kind: "guest" }>,
      forceRefresh = false,
    ): Promise<string | null> => {
      if (!forceRefresh) {
        if (signedGuestTokenRef.current !== null) {
          return signedGuestTokenRef.current;
        }
        const stored = readStoredSignedToken();
        if (stored !== null) {
          signedGuestTokenRef.current = stored;
          return stored;
        }
        if (pendingGuestTokenRef.current !== null) {
          return pendingGuestTokenRef.current;
        }
      } else {
        signedGuestTokenRef.current = null;
        clearStoredSignedToken();
      }

      const promise = (async (): Promise<string | null> => {
        try {
          const issued = await guestAuthClient.issueGuestSession({
            hostEnv: hostBridge.env,
            displayName: guestAuth.displayName,
          });
          signedGuestTokenRef.current = issued.token;
          writeStoredSignedToken(issued.token);
          return issued.token;
        } catch (err) {
          if (isGameApiError(err) && err.status === 404) {
            return null;
          }
          throw err;
        }
      })();

      pendingGuestTokenRef.current = promise;
      try {
        return await promise;
      } finally {
        if (pendingGuestTokenRef.current === promise) {
          pendingGuestTokenRef.current = null;
        }
      }
    },
    [guestAuthClient, hostBridge.env],
  );

  const api = useMemo(
    () =>
      createGameApiClient({
        baseUrl: apiBaseUrl ?? "",
        getHeaders: async () => {
          const auth = await ensureAuth();
          if (auth.kind === "guest") {
            const signedToken = await ensureSignedGuestToken(auth);
            if (signedToken !== null) {
              return buildSignedParticipantHeaders(hostBridge, signedToken);
            }
          }
          return buildParticipantHeaders(hostBridge, auth);
        },
      }),
    [apiBaseUrl, ensureAuth, ensureSignedGuestToken, hostBridge],
  );

  const reload = useCallback(async (): Promise<void> => {
    const seq = ++reloadSeqRef.current;
    const isStale = (): boolean =>
      !mountedRef.current || seq !== reloadSeqRef.current;

    await runActivityReload({
      activityId,
      isStale,
      authenticate: (id) => hostBridge.authenticate(id),
      initActivity: (id) => api.initActivity(id),
      refreshGuestToken: (guestAuth) => ensureSignedGuestToken(guestAuth, true),
      resolveEngine: (engineId) => registry.resolve(engineId),
      configureShare: (payload) => hostBridge.configureShare(payload),
      currentHref: () =>
        typeof window !== "undefined" ? window.location.href : "/",
      onStart: () => {
        inFlightActionRef.current = false;
        authRef.current = null;
        setOauthRedirectUrl(null);
        dispatch({ type: "init_start", activityId });
      },
      onAuthenticated: (auth) => {
        authRef.current = auth;
      },
      onOAuthRedirect: (redirectUrl) => {
        setOauthRedirectUrl(redirectUrl);
        dispatch({
          type: "init_error",
          activityId,
          message: "需要完成宿主授权后方可参与活动",
          code: "UNAUTHORIZED",
        });
      },
      onSuccess: (initResp, engineModule) => {
        setResolvedModule(engineModule);
        dispatch({ type: "init_success", init: initResp });
        onSkinChangeRef.current?.(initResp.activity.skin);
      },
      onError: (message, code) => {
        dispatch({
          type: "init_error",
          activityId,
          message,
          code,
        });
      },
    });
  }, [api, ensureSignedGuestToken, hostBridge, activityId, registry]);

  useEffect(() => {
    void reload();
  }, [reload]);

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

  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;

  const executeLotteryDraw = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (inFlightActionRef.current || current.kind === "drawing") {
      return;
    }
    if (
      !shouldAllowLotteryDrawRequest(
        current.kind,
        inFlightActionRef.current,
        kitTabRef.current,
      ) ||
      current.kind !== "ready"
    ) {
      runtimeRef.current?.reset();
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

      const awaitReveal = runtimeRef.current !== null;
      dispatch({
        type: "draw_resolved",
        draw: drawResp,
        awaitReveal,
      });

      if (runtimeRef.current) {
        runtimeRef.current.dispatch({
          kind: "reveal_draw",
          prizeId: targetPrizeId,
          outcome: drawResp.outcome,
        });
      } else {
        inFlightActionRef.current = false;
      }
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

  const startLotteryDraw = useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    if (current.kind !== "ready" || inFlightActionRef.current) {
      return;
    }
    if (current.data.quota.remainingPlaysToday <= 0) {
      showToast("今日抽奖次数已用完，明天再来试试手气吧");
      runtimeRef.current?.reset();
      return;
    }

    void hostBridge.unlockAudio();
    if (runtimeRef.current) {
      runtimeRef.current.start();
      if (pendingDrawPromiseRef.current) {
        await pendingDrawPromiseRef.current;
      }
      return;
    }
    await executeLotteryDraw();
  }, [executeLotteryDraw, hostBridge, showToast]);

  const startScoreGame = useCallback(async (): Promise<void> => {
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
      if (current.kind === "settled") {
        runtimeRef.current?.reset();
      }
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

  const postGameDraw = useCallback(async (): Promise<void> => {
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

  const submitLead = useCallback(
    async (
      recordId: PrizeRecordId,
      lead: LeadInfo,
    ): Promise<LeadSubmittedPrizeRecord> => {
      const response = await api.submitLead(recordId, { lead });
      return response.record;
    },
    [api],
  );

  const onLeadSubmitted = useCallback(
    (record: LeadSubmittedPrizeRecord): void => {
      dispatch({ type: "lead_submitted", record });
    },
    [],
  );

  const toggleMute = useCallback((): void => {
    void hostBridge.unlockAudio();
    dispatch({ type: "toggle_mute" });
  }, [hostBridge]);

  const resetToReady = useCallback((): void => {
    if (gameModeRef.current === "score") {
      runtimeRef.current?.reset();
    }
    dispatch({ type: "back_to_ready" });
  }, []);

  const closeResultAndOpenPrizes = useCallback((): void => {
    if (gameModeRef.current === "score") {
      runtimeRef.current?.reset();
    }
    dispatch({ type: "back_to_ready" });
    setKitTab("prizes");
  }, []);

  const handleGameEvent = useCallback(
    (event: GameEvent): void => {
      switch (event.kind) {
        case "draw_request": {
          const promise = executeLotteryDraw();
          pendingDrawPromiseRef.current = promise;
          void promise.finally(() => {
            if (pendingDrawPromiseRef.current === promise) {
              pendingDrawPromiseRef.current = null;
            }
          });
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
    [executeLotteryDraw, handleScoreFinish],
  );

  const gameEventHandlerRef = useRef(handleGameEvent);
  gameEventHandlerRef.current = handleGameEvent;

  // Mount GameModule once per activity/engine combination (or explicit snapshot_replace)
  const attachStageContainer = useCallback((node: HTMLDivElement | null) => {
    (stageContainerRef as MutableRefObject<HTMLDivElement | null>).current =
      node;
    setStageElement((prev) => (prev === node ? prev : node));
  }, []);

  useEffect(() => {
    const container = resolveStageMountTarget(
      stageElement,
      stageContainerRef.current,
    );
    return mountStageRuntime({
      container,
      activeModule,
      activeActivity,
      hostEnv: hostBridge.env,
      getMuted: () => getShellMuted(stateRef.current),
      getLatestSkin: () => getShellData(stateRef.current)?.activity.skin,
      getPaused: () =>
        shouldPauseRuntimeForShell(stateRef.current.kind, kitTabRef.current),
      emit: (event) => gameEventHandlerRef.current(event),
      onRuntimeMounted: (runtime) => {
        runtimeRef.current = runtime;
      },
      onRuntimeCleared: () => {
        runtimeRef.current = null;
      },
    });
  }, [
    activeActivity?.activityId,
    activeEngineId,
    activeModule,
    hostBridge.env,
    snapshotMountVersion,
    stageElement,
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

  // Pause runtime while any shell modal is open so motion/timer triggers stay safe
  useEffect(() => {
    if (shouldPauseRuntimeForShell(state.kind, kitTab)) {
      runtimeRef.current?.pause();
    } else {
      runtimeRef.current?.resume();
    }
  }, [state.kind, kitTab]);

  // Listen to EditorPreviewMessage over postMessage for live skin hot-reload
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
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

  return {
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
    attachStageContainer,
    runtimeRef,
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
  };
}
