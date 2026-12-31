import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./lantern-sky.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/lantern-sky-stage-bg.jpg");
const TICKER: readonly string[] = [
  "星夜祈愿客 放飞鎏金天灯 喜获 限量潮玩手办！",
  "明月清风 点亮福灯 喜提 50元代金券",
  "灯火阑珊 收获 招牌奶茶券",
  "长安旅人 喜中 无线蓝牙耳机",
];

export default function LanternSkyPage(props: GamePageProps) {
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
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText = activeActivity?.skin["centerButtonText"]?.trim() || "放飞天灯祈福";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-ls2-stage"
      {...(embedded !== undefined ? { embedded } : {})}
    >
      {shellData && activeActivity ? (
        <div className="gp-ls2-screen">
          <div className="gp-ls2-topbar">
            {onBack ? (
              <button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}>
                <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}
            <div className="gpf-marquee" aria-label="中奖播报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...TICKER, ...TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="gp-ls2-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>
            <button
              type="button"
              className="gp-ls2-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-ls2-hero">
            <span className="gp-ls2-badge">
              <UiIcon name="ui-sky-lantern" size={16} />
              <span>祈福天灯</span>
            </span>
            <h1 className="gp-ls2-title">{formatMainTitle(activeActivity.title)}</h1>
            {activeActivity.subtitle ? <p className="gp-ls2-sub">{activeActivity.subtitle}</p> : null}
          </header>

          <div ref={attachStageContainer} data-testid="stage-host" className="gp-ls2-stage-host" />

          <footer className="gp-ls2-footer">
            <span className="gp-ls2-quota" data-testid="quota-pill">
              今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次
            </span>
            <button
              type="button"
              className="gp-ls2-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? "天灯升空祈福中..." : remaining > 0 ? ctaText : "今日机会已用完"}
            </button>
            <div className="gp-ls2-dock">
              <button
                type="button"
                className="gp-ls2-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} />
                <span>我的奖品</span>
              </button>
              <button type="button" className="gp-ls2-dock-btn" onClick={() => setKitTab("info")}>
                <UiIcon name="ui-rules-scroll" size={15} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-ls2-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={15} />
                <span>排行榜</span>
              </button>
            </div>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
