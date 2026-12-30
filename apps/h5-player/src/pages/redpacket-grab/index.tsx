import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./redpacket-grab.css";

const DEFAULT_REDPACKET_BG = assetUrl(
  "/assets/nano-banana/redpacket-grab-stage-bg.jpg",
);

const REDPACKET_TICKER: readonly string[] = [
  "福气小周 刚拆出 开年定制礼盒！",
  "暖阳同学 撕开红封获 50元代金券",
  "春风十里 喜提 国风香薰礼赞",
  "元气阿琳 拆出 瑞幸咖啡通兑券",
];

export default function RedpacketGrabPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const {
    state,
    shellData,
    activeActivity,
    muted,
    attachStageContainer,
    setKitTab,
    toggleMute,
    startLotteryDraw,
  } = controller;

  const bgImageUrl = resolveStageBgUrl(
    activeActivity?.skin,
    DEFAULT_REDPACKET_BG,
  );
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "拆开好礼";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-rg-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-rg-screen">
          <div className="gp-rg-topbar">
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

            <div className="gpf-marquee" aria-label="中奖播报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...REDPACKET_TICKER, ...REDPACKET_TICKER].map(
                    (entry, idx) => (
                      <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                        {entry}
                      </span>
                    ),
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="gp-rg-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-rg-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-rg-hero">
            <span className="gp-rg-kicker">迎春红金盛典 · 六封任选</span>
            <h1 className="gp-rg-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-rg-sub">
              {activeActivity.subtitle ?? "撕开火漆金印，拆出开年好运礼遇"}
            </p>
          </header>

          <div className="gp-rg-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-rg-stage-host"
            />
          </div>

          <footer className="gp-rg-bottom">
            <div className="gp-rg-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              次拆红包机会
            </div>

            <button
              type="button"
              className="gp-rg-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name={"ui-redpacket" as Parameters<typeof UiIcon>[0]["name"]}
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "火漆揭开拆封中..."
                  : remaining > 0
                    ? ctaText
                    : "今日红包已拆完"}
              </span>
            </button>

            <nav className="gp-rg-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-rg-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-rg-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-rg-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>鸿运榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
