import { ChevronLeft } from "lucide-react";
import { assetUrl } from "../../asset-url.js";
import {
  GamePageFrame,
  formatMainTitle,
  resolveStageBgUrl,
} from "../GamePageFrame.js";
import { UiIcon } from "../UiIcon.js";
import type { GamePageProps } from "../types.js";
import "./wish-tree.css";

const DEFAULT_WISH_TREE_BG = assetUrl("/assets/nano-banana/wish-tree-stage-bg.jpg");

const WISH_TREE_TICKER: readonly string[] = [
  "樱落同学 摇中 樱花国风香薰礼盒！",
  "知夏阿宁 解出 樱花拿铁兑换券",
  "祈安小周 收获 祈福心意伴手礼",
  "晚风木木 喜提 招牌奶茶券",
];

export default function WishTreePage(props: GamePageProps) {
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

  const bgImageUrl = resolveStageBgUrl(activeActivity?.skin, DEFAULT_WISH_TREE_BG);
  const remaining = shellData?.quota.remainingPlaysToday ?? 0;
  const maxPlays = shellData?.quota.maxPlaysPerDay ?? 5;
  const isDrawing = state.kind === "drawing";
  const canDraw = state.kind === "ready" && remaining > 0;
  const ctaText =
    activeActivity?.skin["centerButtonText"]?.trim() || "摇落祈福签";

  return (
    <GamePageFrame
      activityId={activityId}
      controller={controller}
      bgImageUrl={bgImageUrl}
      stageClassName="gp-wt-stage"
      embedded={embedded}
    >
      {shellData && activeActivity ? (
        <div className="gp-wt-screen">
          <div className="gp-wt-topbar">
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

            <div className="gpf-marquee" aria-label="祈福喜报">
              <span className="gpf-marquee-icon" aria-hidden="true">
                <UiIcon name="ui-megaphone" size={16} />
              </span>
              <div className="gpf-marquee-viewport">
                <div className="gpf-marquee-track">
                  {[...WISH_TREE_TICKER, ...WISH_TREE_TICKER].map(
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
              className="gp-wt-icon-btn"
              data-testid="mute-btn"
              aria-label={muted ? "开启音效" : "静音"}
              onClick={toggleMute}
            >
              <UiIcon name={muted ? "ui-sound-off" : "ui-sound-on"} size={18} />
            </button>

            <button
              type="button"
              className="gp-wt-kit-btn"
              data-testid="kit-trigger"
              onClick={() => setKitTab("info")}
            >
              活动锦囊
            </button>
          </div>

          <header className="gp-wt-hero">
            <span className="gp-wt-kicker">樱花神树 · 摇落好运签</span>
            <h1 className="gp-wt-title">
              {formatMainTitle(activeActivity.title)}
            </h1>
            <p className="gp-wt-sub">
              {activeActivity.subtitle ?? "轻摇树梢丝带，落英缤纷展开福签"}
            </p>
          </header>

          <div className="gp-wt-center">
            <div
              ref={attachStageContainer}
              data-testid="stage-host"
              className="gp-wt-stage-host"
            />
          </div>

          <footer className="gp-wt-bottom">
            <div className="gp-wt-quota-pill" data-testid="quota-pill">
              今日剩余{" "}
              <strong data-testid="quota-remaining">
                {remaining}/{maxPlays}
              </strong>{" "}
              次祈福
            </div>

            <button
              type="button"
              className="gp-wt-cta"
              data-testid="lottery-draw-btn"
              disabled={!canDraw}
              onClick={() => void startLotteryDraw()}
            >
              <UiIcon
                name={"ui-blossom-wish" as Parameters<typeof UiIcon>[0]["name"]}
                size={18}
                className="h5p-ui-icon-inline"
              />
              <span>
                {isDrawing
                  ? "花瓣纷飞解签中..."
                  : remaining > 0
                    ? ctaText
                    : "今日祈福已用完"}
              </span>
            </button>

            <nav className="gp-wt-dock" aria-label="快捷入口">
              <button
                type="button"
                className="gp-wt-dock-btn"
                data-testid="my-prizes-btn"
                onClick={() => setKitTab("prizes")}
              >
                <UiIcon name="ui-gift-box" size={16} />
                <span>我的奖品</span>
              </button>
              <button
                type="button"
                className="gp-wt-dock-btn"
                onClick={() => setKitTab("info")}
              >
                <UiIcon name="ui-rules-scroll" size={16} />
                <span>活动规则</span>
              </button>
              <button
                type="button"
                className="gp-wt-dock-btn"
                data-testid="leaderboard-btn"
                onClick={() => setKitTab("leaderboard")}
              >
                <UiIcon name="ui-trophy-cup" size={16} />
                <span>祈福榜</span>
              </button>
            </nav>
          </footer>
        </div>
      ) : null}
    </GamePageFrame>
  );
}
