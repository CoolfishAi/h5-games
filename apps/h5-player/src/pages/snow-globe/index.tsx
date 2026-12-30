import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./snow-globe.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/snow-globe-stage-bg.jpg");
const TICKER: readonly string[] = [
  "冬日星落 摇动水晶雪球 喜中 限量潮玩手办！",
  "白雪小鹿 收获 无线蓝牙耳机",
  "极光阿宁 抽中 50元代金券",
  "城堡甜心 喜提 招牌奶茶券",
];

export default function SnowGlobePage(props: GamePageProps) {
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
  const ctaText = activeActivity?.skin["centerButtonText"]?.trim() || "摇动水晶雪球";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-sg2-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-sg2-screen">
          <div className="gp-sg2-topbar">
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
              className="gp-sg2-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>
            <button
              type="button"
              className="gp-sg2-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-sg2-hero">
            <span className="gp-sg2-badge">
              <UiIcon name="ui-snow-globe" size={16} />
              <span>水晶雪球</span>
            </span>
            <h1 className="gp-sg2-title">{formatMainTitle(activeActivity.title)}</h1>
            {activeActivity.subtitle ? <p className="gp-sg2-sub">{activeActivity.subtitle}</p> : null}
          </header>

          <div ref={attachStageContainer} data-testid="stage-host" className="gp-sg2-stage-host" />

          <footer className="gp-sg2-footer">
            <span className="gp-sg2-quota" data-testid="quota-pill">
              今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次
            </span>
            <button
              type="button"
              className="gp-sg2-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              {isDrawing ? "金雪旋舞中..." : remaining > 0 ? ctaText : "今日机会已用完"}
            </button>
            <div className="gp-sg2-dock">
              <button
                type="button"
                className="gp-sg2-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} />
                <span>我的奖品</span>
              </button>
              <button type="button" className="gp-sg2-dock-btn" onClick={() => setKitTab("info")}>
                <UiIcon name="ui-rules-scroll" size={15} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-sg2-dock-btn"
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
