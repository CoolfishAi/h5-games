import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIdSchema,
  parseActivityId,
  parseEngineId,
  type ActivityId,
  type ActivitySummary,
  type GameEngineManifest,
} from "@h5-games/contract";
import { createHostBridge } from "@h5-games/host-bridge";
import {
  buildParticipantHeaders,
  createGameApiClient,
  isGameApiError,
} from "@h5-games/shell";
import { ActivityGallery } from "./components/ActivityGallery.js";
import {
  BrandLogoSvg,
  FloatingServiceBar,
  QrCodeSvg,
  SiteFooter,
} from "./components/SiteChrome.js";
import { assetUrl } from "./asset-url.js";
import { buildCEndShareUrl } from "./share-url.js";
const LazyWorkbenchPlayerStage = lazy(() =>
  import("./components/WorkbenchPlayerStage.js").then((mod) => ({
    default: mod.WorkbenchPlayerStage,
  })),
);
const LazyMarketingHome = lazy(() =>
  import("./components/MarketingHome.js").then((mod) => ({
    default: mod.MarketingHome,
  })),
);
const LazyPricingPage = lazy(() =>
  import("./components/PricingPage.js").then((mod) => ({
    default: mod.PricingPage,
  })),
);
const LazyCustomerCasesPage = lazy(() =>
  import("./components/CustomerCasesPage.js").then((mod) => ({
    default: mod.CustomerCasesPage,
  })),
);
const LazyRedeemVerifyDesk = lazy(() =>
  import("./components/RedeemVerifyDesk.js").then((mod) => ({
    default: mod.RedeemVerifyDesk,
  })),
);
const LazySkinPreviewDrawer = lazy(() =>
  import("./components/SkinPreviewDrawer.js").then((mod) => ({
    default: mod.SkinPreviewDrawer,
  })),
);
const LazyActivityEditorDesk = lazy(() =>
  import("./components/ActivityEditorDesk.js").then((mod) => ({
    default: mod.ActivityEditorDesk,
  })),
);
const LazyAnalyticsDashboard = lazy(() =>
  import("./components/AnalyticsDashboard.js").then((mod) => ({
    default: mod.AnalyticsDashboard,
  })),
);
const LazyQrPosterModal = lazy(() =>
  import("./components/QrPosterModal.js").then((mod) => ({
    default: mod.QrPosterModal,
  })),
);
import {
  resolveActivityVisualMeta,
  type WorkbenchView,
} from "./saas-assets.js";

const DEFAULT_ACTIVITY_ID = parseActivityId("act-spring-wheel");
const DEFAULT_ENGINE_ID = parseEngineId("wheel-lottery");

function readInitialActivityIdFromUrl(): ActivityId | null {
  if (typeof window === "undefined") {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("activity");
  const parsed = ActivityIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function readInitialViewFromUrl(hasActivity: boolean): WorkbenchView {
  if (hasActivity) {
    return "player";
  }
  if (typeof window === "undefined") {
    return "gallery";
  }
  const tab = new URLSearchParams(window.location.search).get("view");
  switch (tab) {
    case "home":
    case "gallery":
    case "player":
    case "editor":
    case "analytics":
    case "verify":
    case "pricing":
    case "cases":
      return tab;
    default:
      return "gallery";
  }
}

export function App() {
  const hostBridge = useMemo(() => createHostBridge(), []);

  const initialActivityFromUrl = useMemo(
    () => readInitialActivityIdFromUrl(),
    [],
  );
  const [view, setView] = useState<WorkbenchView>(() =>
    readInitialViewFromUrl(initialActivityFromUrl !== null),
  );
  const [selectedActivityId, setSelectedActivityId] = useState<ActivityId>(
    initialActivityFromUrl ?? DEFAULT_ACTIVITY_ID,
  );
  const [activities, setActivities] = useState<readonly ActivitySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [skinDrawerOpen, setSkinDrawerOpen] = useState(false);
  const [qrPosterOpen, setQrPosterOpen] = useState(false);
  const [activeSkin, setActiveSkin] = useState<Readonly<Record<string, string>>>(
    {},
  );
  const [defaultSkinsByActivity, setDefaultSkinsByActivity] = useState<
    Readonly<Record<string, Readonly<Record<string, string>>>>
  >({});
  const [copiedLink, setCopiedLink] = useState(false);

  const api = useMemo(
    () =>
      createGameApiClient({
        baseUrl: "",
        getHeaders: async () => {
          const auth = await hostBridge.authenticate(DEFAULT_ACTIVITY_ID);
          return buildParticipantHeaders(hostBridge, auth);
        },
      }),
    [hostBridge],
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

  const navigateTo = (nextView: WorkbenchView): void => {
    setView(nextView);
    if (nextView !== "player") {
      setSkinDrawerOpen(false);
      setQrPosterOpen(false);
      setActiveManifest(undefined);
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextView === "player") {
        url.searchParams.set("activity", selectedActivityId);
        url.searchParams.delete("view");
      } else {
        url.searchParams.delete("activity");
        if (nextView === "gallery") {
          url.searchParams.delete("view");
        } else {
          url.searchParams.set("view", nextView);
        }
      }
      window.history.replaceState(null, "", url.toString());
    }
  };

  const handleOpenActivity = (activityId: ActivityId): void => {
    if (activityId !== selectedActivityId) {
      setSelectedActivityId(activityId);
      setActiveSkin({});
      setActiveManifest(undefined);
    }
    setView("player");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("activity", activityId);
      url.searchParams.delete("view");
      window.history.replaceState(null, "", url.toString());
    }
  };

  const handleSkinChange = useCallback(
    (skin: Readonly<Record<string, string>>): void => {
      setActiveSkin(skin);
      if (Object.keys(skin).length === 0) {
        return;
      }
      setDefaultSkinsByActivity((prev) =>
        prev[selectedActivityId] !== undefined
          ? prev
          : { ...prev, [selectedActivityId]: skin },
      );
    },
    [selectedActivityId],
  );

  const handleBackToGallery = (): void => {
    navigateTo("gallery");
  };

  const handleCopyShareLink = async (): Promise<void> => {
    if (typeof window === "undefined") {
      return;
    }
    const cEndUrl = buildCEndShareUrl(selectedActivityId);
    try {
      await navigator.clipboard.writeText(cEndUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const activeSummary = activities.find(
    (item) => item.activityId === selectedActivityId,
  );
  const cEndShareUrl = useMemo(
    () => buildCEndShareUrl(selectedActivityId),
    [selectedActivityId],
  );
  const activeVisualMeta = useMemo(
    () =>
      resolveActivityVisualMeta({
        activityId: selectedActivityId,
        engineId: activeSummary?.engineId ?? DEFAULT_ENGINE_ID,
      }),
    [selectedActivityId, activeSummary?.engineId],
  );
  const posterCoverUrl = useMemo(() => {
    const rawCover = activeSummary?.coverImageUrl;
    if (!rawCover) {
      return activeVisualMeta.coverUrl;
    }
    return rawCover.startsWith("/assets/") ? assetUrl(rawCover) : rawCover;
  }, [activeSummary?.coverImageUrl, activeVisualMeta.coverUrl]);
  const [activeManifest, setActiveManifest] = useState<
    GameEngineManifest | undefined
  >(undefined);

  return (
    <div className="app-root">
      {/* Sticky Light SaaS Top Navigation Bar */}
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <div className="app-brand-cluster">
            <button
              type="button"
              className="app-brand"
              onClick={handleBackToGallery}
            >
              <span className="app-brand-mark">
                <BrandLogoSvg />
              </span>
              <span>酷鱼互动</span>
            </button>
            <span className="app-sub-badge">酷鱼AI旗下产品</span>
            <span className="app-wecom-badge">✓ 企业微信服务商</span>
          </div>

          <nav className="app-nav" aria-label="主导航">
            <button
              type="button"
              data-testid="workbench-nav-home"
              className={`app-nav-item${view === "home" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("home")}
            >
              首页
            </button>
            <button
              type="button"
              data-testid="workbench-nav-gallery"
              className={`app-nav-item${view === "gallery" ? " app-nav-active" : ""}`}
              onClick={handleBackToGallery}
            >
              模板广场
            </button>
            <button
              type="button"
              data-testid="workbench-nav-player"
              className={`app-nav-item${view === "player" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("player")}
            >
              活动体验
            </button>
            <button
              type="button"
              data-testid="workbench-nav-editor"
              className={`app-nav-item${view === "editor" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("editor")}
            >
              活动配置
            </button>
            <button
              type="button"
              data-testid="workbench-nav-analytics"
              className={`app-nav-item${view === "analytics" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("analytics")}
            >
              数据漏斗
            </button>
            <button
              type="button"
              data-testid="workbench-nav-verify"
              className={`app-nav-item${view === "verify" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("verify")}
            >
              核销台
            </button>
            <button
              type="button"
              data-testid="workbench-nav-pricing"
              className={`app-nav-item${view === "pricing" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("pricing")}
            >
              价格
            </button>
            <button
              type="button"
              data-testid="workbench-nav-cases"
              className={`app-nav-item${view === "cases" ? " app-nav-active" : ""}`}
              onClick={() => navigateTo("cases")}
            >
              案例
            </button>
          </nav>

          <div className="app-topbar-right">
            {view === "player" ? (
              <button
                type="button"
                data-testid="workbench-skin-toggle"
                className={`app-skin-toggle${skinDrawerOpen ? " app-skin-toggle-on" : ""}`}
                onClick={() => setSkinDrawerOpen((prev) => !prev)}
              >
                <span className="app-skin-dot" aria-hidden="true" />
                <span>皮肤实时调试</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="app-auth-pill app-auth-pill-primary"
                  onClick={() => navigateTo("gallery")}
                >
                  免费体验
                </button>
                <button
                  type="button"
                  className="app-auth-pill app-auth-pill-outline"
                  onClick={() => navigateTo("verify")}
                >
                  核销控制台
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="app-main">
        {view === "home" ? (
          <Suspense fallback={null}>
            <LazyMarketingHome
              activities={activities}
              onNavigate={navigateTo}
              onSelectActivity={handleOpenActivity}
            />
          </Suspense>
        ) : null}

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
          <>
            {activities.length > 0 ? (
              <div className="saas-switcher-strip">
                <div className="saas-switcher-inner">
                  <div
                    className="app-activity-switcher"
                    role="group"
                    aria-label="切换活动"
                  >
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
                </div>
              </div>
            ) : null}

            <div className="app-player-workspace">
              <div className="app-player-column">
                <div className="saas-telemetry-pill">
                  <span className="saas-telemetry-dot" aria-hidden="true" />
                  <span className="saas-telemetry-code">
                    引擎：{activeSummary?.engineId ?? "loading"}
                  </span>
                  <span>·</span>
                  <span>服务端权威抽奖</span>
                  <span>·</span>
                  <span className="saas-telemetry-highlight">
                    postMessage 热更新 0ms
                  </span>
                </div>

                <div className="saas-player-stage-row">
                  <div className="saas-phone-wrap">
                    <Suspense
                      fallback={
                        <div className="app-gallery-status">
                          <div className="app-spinner" aria-hidden="true" />
                          <p>正在加载互动舞台...</p>
                        </div>
                      }
                    >
                      <LazyWorkbenchPlayerStage
                        key={selectedActivityId}
                        activityId={selectedActivityId}
                        engineId={activeSummary?.engineId}
                        hostBridge={hostBridge}
                        onBack={handleBackToGallery}
                        onSkinChange={handleSkinChange}
                        onManifestResolved={setActiveManifest}
                      />
                    </Suspense>
                  </div>

                  <aside className="saas-qr-helper-card" aria-label="真机链接信息">
                    <h3 className="saas-qr-title">扫码真机体验</h3>
                    <p className="saas-qr-sub">独立 C 端轻量入口 (&lt;150KB)</p>
                    <div className="saas-qr-box">
                      <QrCodeSvg size={96} value={cEndShareUrl} />
                    </div>
                    <div className="saas-qr-meta-list">
                      <div className="saas-qr-meta-row">
                        <span className="saas-qr-meta-k">活动 ID</span>
                        <span className="saas-qr-meta-v">
                          {selectedActivityId}
                        </span>
                      </div>
                      <div className="saas-qr-meta-row">
                        <span className="saas-qr-meta-k">奖品池</span>
                        <span className="saas-qr-meta-v">
                          {activeSummary ? `${activeSummary.prizeCount} 项` : "—"}
                        </span>
                      </div>
                      <div className="saas-qr-meta-row">
                        <span className="saas-qr-meta-k">引擎</span>
                        <span className="saas-qr-meta-v">
                          {activeManifest?.name ?? "按需懒加载"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="open-qr-poster-btn"
                      className="app-btn app-btn-primary app-btn-full"
                      onClick={() => setQrPosterOpen(true)}
                    >
                      生成分享海报 (PNG)
                    </button>
                    <button
                      type="button"
                      className="app-btn app-btn-secondary app-btn-full"
                      onClick={() => void handleCopyShareLink()}
                    >
                      {copiedLink ? "已复制 C 端链接 ✓" : "复制 C 端分享链接"}
                    </button>
                  </aside>
                </div>
              </div>

              {skinDrawerOpen ? (
                <Suspense fallback={null}>
                  <LazySkinPreviewDrawer
                    open={skinDrawerOpen}
                    activityId={selectedActivityId}
                    manifest={activeManifest}
                    currentSkin={activeSkin}
                    initialSkin={defaultSkinsByActivity[selectedActivityId]}
                    onClose={() => setSkinDrawerOpen(false)}
                  />
                </Suspense>
              ) : null}
            </div>
          </>
        ) : null}

        {view === "editor" ? (
          <Suspense fallback={null}>
            <LazyActivityEditorDesk
              api={api}
              activities={activities}
              initialActivityId={selectedActivityId}
              onSaved={async (savedId) => {
                setSelectedActivityId(savedId);
                await fetchActivities();
              }}
              onPreviewActivity={handleOpenActivity}
            />
          </Suspense>
        ) : null}

        {view === "analytics" ? (
          <Suspense fallback={null}>
            <LazyAnalyticsDashboard
              api={api}
              activities={activities}
              onSelectActivity={handleOpenActivity}
            />
          </Suspense>
        ) : null}

        {view === "verify" ? (
          <Suspense fallback={null}>
            <LazyRedeemVerifyDesk api={api} />
          </Suspense>
        ) : null}

        {view === "pricing" ? (
          <Suspense fallback={null}>
            <LazyPricingPage onNavigate={navigateTo} />
          </Suspense>
        ) : null}

        {view === "cases" ? (
          <Suspense fallback={null}>
            <LazyCustomerCasesPage onSelectActivity={handleOpenActivity} />
          </Suspense>
        ) : null}
      </main>

      {qrPosterOpen ? (
        <Suspense fallback={null}>
          <LazyQrPosterModal
            open={qrPosterOpen}
            activityId={selectedActivityId}
            title={activeSummary?.title ?? selectedActivityId}
            subtitle={activeSummary?.subtitle}
            coverUrl={posterCoverUrl}
            shareUrl={cEndShareUrl}
            onClose={() => setQrPosterOpen(false)}
          />
        </Suspense>
      ) : null}

      {view !== "player" ? <SiteFooter onNavigate={navigateTo} /> : null}

      {view === "gallery" || view === "home" ? (
        <FloatingServiceBar
          onOpenPricing={() => navigateTo("pricing")}
          onOpenVerify={() => navigateTo("verify")}
        />
      ) : null}
    </div>
  );
}
