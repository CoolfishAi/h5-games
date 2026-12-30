import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import { GamePageFrame, formatMainTitle, resolveStageBgUrl } from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./koi-pond.css";

const DEFAULT_BG = assetUrl("/assets/nano-banana/koi-pond-stage-bg.jpg");
const TICKER: readonly string[] = [
  "锦鲤小满 唤出金鲤 赢得 定制礼盒！",
  "青岚同学 祈福抽中 50元代金券",
  "荷风阿琳 收获 瑞幸咖啡券",
  "游鲤先生 喜提 降噪耳机",
];

export default function KoiPondPage(props: GamePageProps) {
  const { activityId, controller, embedded, onBack } = props;
  const { state, shellData, activeActivity, muted, attachStageContainer, setKitTab, toggleMute, startLotteryDraw } = controller;
  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText = activeActivity?.skin["centerButtonText"]?.trim() || "投币唤锦鲤";

  return (
    <GamePageFrame activityId={activityId} controller={controller} bgImageUrl={bgImageUrl} stageClassName="gp-kp-stage" embedded={embedded}>
      {shellData && activeActivity ? (
        <div className="gp-kp-screen">
          <div className="gp-kp-topbar">
            {onBack ? (
              <button type="button" className="gpf-back-btn" aria-label="返回活动广场" onClick={onBack}>
                <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}
            <div className="gpf-marquee" aria-label="中奖播报">
              <span className="gpf-marquee-icon" aria-hidden="true"><UiIcon name="ui-megaphone" size={16} /></span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...TICKER, ...TICKER].map((entry, idx) => (
                    <span className="gpf-marquee-item" key={`${entry}-${idx}`}>{entry}</span>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="gp-kp-icon-btn" data-testid="mute-btn" aria-label={muted ? "开启音效" : "静音"} onClick={toggleMute}>
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>
            <button type="button" className="gp-kp-kit-btn" data-testid="kit-trigger" onClick={() => setKitTab("info")}>活动锦囊</button>
          </div>
          <header className="gp-kp-hero">
            <span className="gp-kp-badge"><UiIcon name="ui-koi-fish" size={16} /><span>国风锦鲤</span></span>
            <h1 className="gp-kp-title">{formatMainTitle(activeActivity.title)}</h1>
            {activeActivity.subtitle ? <p className="gp-kp-sub">{activeActivity.subtitle}</p> : null}
          </header>
          <div ref={attachStageContainer} data-testid="stage-host" className="gp-kp-stage-host" />
          <footer className="gp-kp-footer">
            <span className="gp-kp-quota" data-testid="quota-pill">
              今日剩余 <strong data-testid="quota-remaining">{remaining}/{maxPlays}</strong> 次
            </span>
            <button type="button" className="gp-kp-cta" data-testid="lottery-draw-btn" disabled={!canDraw} onClick={() => void startLotteryDraw()}>
              {isDrawing ? "锦鲤游动中..." : remaining > 0 ? ctaText : "今日机会已用完"}
            </button>
            <div className="gp-kp-dock">
              <button type="button" className="gp-kp-dock-btn" data-testid="my-prizes-btn" onClick={() => setKitTab("prizes")}>
                <UiIcon name="ui-gift-box" size={15} /><span>我的奖品</span>
              </button>
              <button type="button" className="gp-kp-dock-btn" onClick={() => setKitTab("info")}>
                <UiIcon name="ui-rules-scroll" size={15} /><span>活动规则</span>
              </button>
              <button type="button" className="gp-kp-dock-btn" data-testid="leaderboard-btn" onClick={() => setKitTab("leaderboard")}>
                <UiIcon name="ui-trophy-cup" size={15} /><span>排行榜</span>
              </button>
            </div>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
