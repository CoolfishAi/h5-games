import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./slot-machine.css";

const DEFAULT_SLOT_BG = assetUrl("/assets/nano-banana/slot-machine-stage-bg.jpg");

const SLOT_TICKER_ITEMS: readonly string[] = [
  "幸运欧皇 拉出了 头奖 降噪蓝牙耳机",
  "霓虹达人 拉出了 年度黑金 VIP 会员卡",
  "咖啡星人 拉出了 现磨美式咖啡通兑券",
  "锦鲤小陆 拉出了 50 元无门槛代金券",
];

export default function SlotMachinePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_SLOT_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const participantCount = (
    21480 + (shellData?.quota.totalPlaysUsed ?? 0)
  ).toLocaleString("zh-CN");
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "拉杆赢大奖";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-slot-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-slot-screen">
          <div className="gp-slot-topbar">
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
                <UiIcon name="ui-sparkle-star" size={15} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...SLOT_TICKER_ITEMS, ...SLOT_TICKER_ITEMS].map(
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
              className="gp-slot-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-slot-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-slot-hero">
            <span className="gp-slot-kicker">JACKPOT 777 · 三连即中</span>
            <h1 className="gp-slot-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-slot-sub">
              {activeActivity.subtitle ?? "点击拉杆或主按钮，三轮同图标赢好礼"}
            </p>
          </header>

          <div className="gp-slot-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-slot-stage-host"
            />
          </div>

          <footer className="gp-slot-footer">
            <div className="gp-slot-stats">
              <span className="gp-slot-stat-pill">
                已有 <strong>{participantCount}</strong> 人拉杆
              </span>
              <span className="gp-slot-stat-pill" data-testid="quota-pill">
                今日剩余{" "}
                <strong data-testid="quota-remaining">
                  {remaining}/{maxPlays}
                </strong>{" "}
                次
              </span>
            </div>

            <button
              type="button"
              className="gp-slot-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon name="ui-sparkle-star" size={18} className="h5p-ui-icon-inline" />
              <span>
                {isDrawing
                  ? "三轮极速飞转中..."
                  : remaining > 0
                    ? ctaText
                    : "今日机会已用完"}
              </span>
            </button>

            <nav className="gp-slot-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-slot-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={15} className="h5p-ui-icon-inline" />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-slot-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={15} className="h5p-ui-icon-inline" />
                <span>活动说明</span>
              </button>
              <button
                type="button"
                className="gp-slot-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={15} className="h5p-ui-icon-inline" />
                <span>排行榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
