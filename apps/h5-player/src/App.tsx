import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIdSchema,
  parseActivityId,
  type ActivityId,
  type ActivitySummary,
} from "@h5-games/contract";
import { fallingCatchModule } from "@h5-games/game-falling-catch";
import { gridLotteryModule } from "@h5-games/game-grid-lottery";
import { quizStandardModule } from "@h5-games/game-quiz-standard";
import { scratchCardModule } from "@h5-games/game-scratch-card";
import { wheelLotteryModule } from "@h5-games/game-wheel-lottery";
import { createHostBridge } from "@h5-games/host-bridge";
import {
  ActivityShell,
  buildParticipantHeaders,
  createGameApiClient,
  createGameRegistry,
  isGameApiError,
} from "@h5-games/shell";
import { ActivityGallery } from "./components/ActivityGallery.js";
import { RedeemVerifyDesk } from "./components/RedeemVerifyDesk.js";
import { SkinPreviewDrawer } from "./components/SkinPreviewDrawer.js";

type AppView = "gallery" | "player" | "verify";

const DEFAULT_ACTIVITY_ID = parseActivityId("act-spring-wheel");

function readInitialActivityIdFromUrl(): ActivityId | null {
  if (typeof window === "undefined") {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("activity");
  const parsed = ActivityIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function App() {
  const registry = useMemo(
    () =>
      createGameRegistry([
        wheelLotteryModule,
        fallingCatchModule,
        quizStandardModule,
        gridLotteryModule,
        scratchCardModule,
      ]),
    [],
  );
  const hostBridge = useMemo(() => createHostBridge(), []);

  const initialActivityFromUrl = useMemo(() => readInitialActivityIdFromUrl(), []);
  const [view, setView] = useState<AppView>(
    initialActivityFromUrl ? "player" : "gallery",
  );
  const [selectedActivityId, setSelectedActivityId] = useState<ActivityId>(
    initialActivityFromUrl ?? DEFAULT_ACTIVITY_ID,
  );
  const [activities, setActivities] = useState<readonly ActivitySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [skinDrawerOpen, setSkinDrawerOpen] = useState(false);
  const [activeSkin, setActiveSkin] = useState<Readonly<Record<string, string>>>(
    {},
  );

  const api = useMemo(
    () =>
      createGameApiClient({
        baseUrl: "",
        getHeaders: async () => {
          const auth = await hostBridge.authenticate(selectedActivityId);
          return buildParticipantHeaders(hostBridge, auth);
        },
      }),
    [hostBridge, selectedActivityId],
  );

  const fetchActivities = useCallback(async (): Promise<void> => {
    setLoadingList(true);
    setListError(null);
    try {
      const response = await api.listActivities();
      setActivities(response.activities);
    } catch (err) {
      setListError(
        isGameApiError(err)
          ? err.apiError.message
          : err instanceof Error
            ? err.message
            : "无法加载活动列表",
      );
    } finally {
      setLoadingList(false);
    }
  }, [api]);

  useEffect(() => {
    void fetchActivities();
  }, [fetchActivities]);

  const handleOpenActivity = (activityId: ActivityId): void => {
    setSelectedActivityId(activityId);
    setView("player");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("activity", activityId);
      window.history.replaceState(null, "", url.toString());
    }
  };

  const handleBackToGallery = (): void => {
    setView("gallery");
    setSkinDrawerOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("activity");
      window.history.replaceState(null, "", url.toString());
    }
  };

  const activeSummary = activities.find(
    (item) => item.activityId === selectedActivityId,
  );
  const activeManifest = activeSummary
    ? registry.get(activeSummary.engineId)?.manifest
    : selectedActivityId.includes("wheel")
      ? wheelLotteryModule.manifest
      : selectedActivityId.includes("quiz")
        ? quizStandardModule.manifest
        : selectedActivityId.includes("grid") ||
            selectedActivityId.includes("blindbox")
          ? gridLotteryModule.manifest
          : selectedActivityId.includes("scratch")
            ? scratchCardModule.manifest
            : fallingCatchModule.manifest;

  return (
    <div className="app-root">
      <header className="app-topbar">
        <button
          type="button"
          className="app-brand"
          onClick={handleBackToGallery}
        >
          <span className="app-brand-mark" aria-hidden="true">
            ★
          </span>
          <span className="app-brand-name">酷鱼互动 H5</span>
        </button>

        <nav className="app-nav" aria-label="主导航">
          <button
            type="button"
            className={`app-nav-item${view === "gallery" ? " app-nav-active" : ""}`}
            onClick={handleBackToGallery}
          >
            活动广场
          </button>
          <button
            type="button"
            className={`app-nav-item${view === "player" ? " app-nav-active" : ""}`}
            onClick={() => setView("player")}
          >
            活动体验
          </button>
          <button
            type="button"
            className={`app-nav-item${view === "verify" ? " app-nav-active" : ""}`}
            onClick={() => {
              setSkinDrawerOpen(false);
              setView("verify");
            }}
          >
            兑换码核销台
          </button>
        </nav>

        <div className="app-topbar-right">
          {view === "player" ? (
            <button
              type="button"
              className={`app-skin-toggle${skinDrawerOpen ? " app-skin-toggle-on" : ""}`}
              onClick={() => setSkinDrawerOpen((prev) => !prev)}
            >
              🎨 皮肤实时调试
            </button>
          ) : null}
        </div>
      </header>

      <main className="app-main">
        {view === "gallery" ? (
          <ActivityGallery
            activities={activities}
            loading={loadingList}
            error={listError}
            onRetry={() => void fetchActivities()}
            onSelectActivity={handleOpenActivity}
          />
        ) : null}

        {view === "player" ? (
          <div className="app-player-workspace">
            <div className="app-player-column">
              {activities.length > 0 ? (
                <div className="app-activity-switcher" role="group" aria-label="切换活动">
                  {activities.map((item) => (
                    <button
                      type="button"
                      key={item.activityId}
                      className={`app-switch-chip${item.activityId === selectedActivityId ? " app-switch-chip-active" : ""}`}
                      onClick={() => handleOpenActivity(item.activityId)}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              ) : null}

              <ActivityShell
                key={selectedActivityId}
                activityId={selectedActivityId}
                registry={registry}
                hostBridge={hostBridge}
                onBack={handleBackToGallery}
                onSkinChange={setActiveSkin}
              />
            </div>

            <SkinPreviewDrawer
              open={skinDrawerOpen}
              activityId={selectedActivityId}
              manifest={activeManifest}
              currentSkin={activeSkin}
              onClose={() => setSkinDrawerOpen(false)}
            />
          </div>
        ) : null}

        {view === "verify" ? <RedeemVerifyDesk api={api} /> : null}
      </main>
    </div>
  );
}
