import type { CSSProperties, ReactNode } from "react";
import type { ActivityId } from "@h5-games/contract";
import {
  ActivityKitModal,
  PrizeResultModal,
  SettledModal,
  type ActivityControllerHandle,
} from "@h5-games/shell";
import "./game-page-frame.css";

export function toCssBackgroundImage(url: string): string {
  const escaped = url.replace(/["'()\\\r\n]/g, (ch) => encodeURIComponent(ch));
  return `url("${escaped}")`;
}

export function resolveStageBgUrl(
  skin: Readonly<Record<string, string>> | undefined,
  fallbackUrl: string,
): string {
  if (skin && "bgImage" in skin) {
    return skin["bgImage"]?.trim() ?? "";
  }
  return fallbackUrl;
}

export function formatMainTitle(title: string): string {
  const parts = title.split(/[·|]/);
  return (parts[0] ?? title).trim();
}

export interface GamePageFrameProps {
  readonly activityId: ActivityId;
  readonly controller: ActivityControllerHandle;
  readonly bgImageUrl: string;
  readonly stageClassName?: string;
  readonly embedded?: boolean;
  readonly children: ReactNode;
}

export function GamePageFrame(props: GamePageFrameProps) {
  const {
    activityId,
    controller,
    bgImageUrl,
    stageClassName,
    embedded = false,
    children,
  } = props;
  const {
    state,
    shellData,
    activeActivity,
    safeArea,
    api,
    kitTab,
    setKitTab,
    toastMessage,
    oauthRedirectUrl,
    reload,
    startScoreGame,
    postGameDraw,
    submitLead,
    onLeadSubmitted,
    resetToReady,
    closeResultAndOpenPrizes,
  } = controller;

  const activeEngineId = activeActivity?.engineId ?? "";
  const themePrimary = activeActivity?.skin["themePrimary"]?.trim() || "#e11d48";
  const accentColor = activeActivity?.skin["accentColor"]?.trim() || "#fbbf24";
  const themeBgTop = activeActivity?.skin["themeBgTop"]?.trim() || "#7f1d1d";
  const themeBgBottom = activeActivity?.skin["themeBgBottom"]?.trim() || "#240808";
  const hasBgImage = bgImageUrl.trim().length > 0;
  const bgCss = hasBgImage ? toCssBackgroundImage(bgImageUrl) : undefined;

  const stageStyle = {
    "--gp-primary": themePrimary,
    "--gp-accent": accentColor,
    "--gp-bg-top": themeBgTop,
    "--gp-bg-bottom": themeBgBottom,
    paddingTop: !embedded && safeArea.top > 0 ? `${safeArea.top}px` : undefined,
    paddingBottom:
      !embedded && safeArea.bottom > 0 ? `${safeArea.bottom}px` : undefined,
    ...(hasBgImage
      ? { backgroundImage: bgCss }
      : {
          backgroundImage: `linear-gradient(180deg, ${themeBgTop} 0%, ${themeBgBottom} 100%)`,
        }),
  } as CSSProperties;

  return (
    <div
      className={`gpf-viewport${embedded ? " gpf-viewport-embedded" : ""}`}
    >
      {!embedded ? (
        <>
          <div
            className="gpf-ambient-backdrop"
            style={
              hasBgImage
                ? { backgroundImage: bgCss }
                : {
                    background: `linear-gradient(180deg, ${themeBgTop} 0%, ${themeBgBottom} 100%)`,
                  }
            }
            aria-hidden="true"
          />
          <div className="gpf-ambient-scrim" aria-hidden="true" />
        </>
      ) : null}

      <div
        className={`gpf-stage${stageClassName ? ` ${stageClassName}` : ""}`}
        style={stageStyle}
        data-testid="activity-shell"
        data-shell-state={state.kind}
        data-activity-id={activityId}
        data-engine-id={activeEngineId}
      >
        {state.kind === "loading" ? (
          <div className="gpf-state-overlay">
            <div className="h5s-spinner" aria-hidden="true" />
            <p className="gpf-state-text">正在进入活动现场...</p>
          </div>
        ) : null}

        {state.kind === "error" && state.previousData === null ? (
          <div className="gpf-state-overlay">
            <div className="h5s-error-icon" aria-hidden="true">
              !
            </div>
            <h3 className="gpf-state-title">活动加载受阻</h3>
            <p className="gpf-state-text">{state.message}</p>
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

        {shellData && activeActivity ? children : null}

        {toastMessage ? (
          <div className="h5s-toast" role="status" data-testid="shell-toast">
            {toastMessage}
          </div>
        ) : null}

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
