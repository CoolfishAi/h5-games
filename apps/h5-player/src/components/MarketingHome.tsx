import {
  ArrowRight,
  Flame,
  MessageCircle,
  PartyPopper,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  Zap,
} from "lucide-react";
import type { ActivityId, ActivitySummary } from "@h5-games/contract";
import { assetUrl } from "../asset-url.js";
import {
  resolveActivityVisualMeta,
  type WorkbenchView,
} from "../saas-assets.js";

export interface MarketingHomeProps {
  readonly activities: readonly ActivitySummary[];
  readonly onNavigate: (view: WorkbenchView) => void;
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

const SOLUTIONS = [
  {
    icon: <Users size={22} strokeWidth={2} color="#2563eb" />,
    bg: "#EBF2FF",
    title: "公众号 / 企微涨粉",
    desc: "结合企微授权与助力裂变，通过幸运大转盘与打卡签到低成本提升私域粉丝留存。",
    rec: "推荐：大转盘 / 企微打卡",
  },
  {
    icon: <Store size={22} strokeWidth={2} color="#059669" />,
    bg: "#ECFDF5",
    title: "线下门店引流核销",
    desc: "线上发放咖啡券与立减兑换码，到店出示经核销台 42ms 防重放核销，核销率倍增。",
    rec: "推荐：刮刮乐 / 核销台",
  },
  {
    icon: <PartyPopper size={22} strokeWidth={2} color="#e11d48" />,
    bg: "#FFF1F2",
    title: "品牌节日传播破圈",
    desc: "同一接物引擎 5 分钟换皮春节红包雨、中秋月饼雨，高颜 3D 视觉自带社交分享力。",
    rec: "推荐：天降红包雨 / 月饼雨",
  },
  {
    icon: <ShoppingBag size={22} strokeWidth={2} color="#d97706" />,
    bg: "#FEF3C7",
    title: "电商大促发券转化",
    desc: "九宫格跑马灯、潮玩盲盒与限时神券组合发奖，显著提升商品加购与下单客单价。",
    rec: "推荐：九宫格 / 盲盒拆惊喜",
  },
  {
    icon: <Zap size={22} strokeWidth={2} color="#7c3aed" />,
    bg: "#F5F3FF",
    title: "展会与发布会现场",
    desc: "大屏摇一摇与限时知识竞答引爆现场氛围，高分排行榜实时刷新，自动留资沉淀线索。",
    rec: "推荐：现场摇一摇 / 知识竞答",
  },
  {
    icon: <MessageCircle size={22} strokeWidth={2} color="#0284c7" />,
    bg: "#F0F9FF",
    title: "私域社群活跃留存",
    desc: "每日 5 次自然日零点自动重置配额，搭配排行榜冲榜机制，让私域用户每日回访。",
    rec: "推荐：知识竞答 / 每日打卡",
  },
] as const;

export function MarketingHome(props: MarketingHomeProps) {
  const featured = props.activities.slice(0, 5);
  const engineCount =
    new Set(props.activities.map((item) => item.engineId)).size || 103;

  return (
    <div className="saas-page-wrap">
      <section className="saas-home-hero">
        <div className="saas-home-hero-inner">
          <div>
            <span className="app-desk-kicker" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={14} strokeWidth={2.2} />
              企业微信官方服务商 · {engineCount} 大自研互动游戏引擎
            </span>
            <h1 className="saas-hero-display">
              1 分钟零代码上线
              <br />
              企业级 H5 互动营销平台
            </h1>
            <p className="saas-hero-lead">
              内置幸运大转盘、红包雨、知识竞答、九宫格、盲盒、刮刮乐等海量爆款模板，支持纯配置
              0ms 实时换皮、服务端防刷抽奖与线下兑换码闭环核销。
            </p>
            <div className="saas-cta-row">
              <button
                type="button"
                className="app-btn app-btn-primary app-btn-pill"
                onClick={() => props.onNavigate("gallery")}
              >
                0 元免费试用模板广场
              </button>
              <button
                type="button"
                className="app-btn app-btn-outline app-btn-pill"
                onClick={() => props.onNavigate("player")}
              >
                在线体验换皮工作台 <ArrowRight size={15} strokeWidth={2.2} style={{ display: "inline", verticalAlign: "-3px", marginLeft: 2 }} />
              </button>
            </div>

            <div className="saas-trust-grid">
              <div>
                <div className="saas-trust-val">100+</div>
                <div className="saas-trust-lbl">行业爆款模板</div>
              </div>
              <div>
                <div className="saas-trust-val">0ms</div>
                <div className="saas-trust-lbl">可视化换皮预览</div>
              </div>
              <div>
                <div className="saas-trust-val">99.99%</div>
                <div className="saas-trust-lbl">并发防超发保障</div>
              </div>
              <div>
                <div className="saas-trust-val">PG+Redis</div>
                <div className="saas-trust-lbl">生产级核销闭环</div>
              </div>
            </div>
          </div>

          <div className="saas-hero-art-card">
            <img
              src={assetUrl("/assets/saas/home-saas-hero.jpg")}
              alt="酷鱼互动 H5 营销引擎 3D 预览"
            />
          </div>
        </div>
      </section>

      <section className="saas-section saas-section-white">
        <div className="saas-section-inner">
          <div className="saas-section-head-center">
            <h2 className="saas-section-h2">覆盖 6 大高频商业营销场景</h2>
            <p className="saas-section-sub">
              从线上裂变涨粉到线下门店核销，一套 H5 互动中台打通全链路转化
            </p>
          </div>

          <div className="saas-solutions-grid">
            {SOLUTIONS.map((item) => (
              <article className="saas-solution-card" key={item.title}>
                <div
                  className="saas-solution-icon"
                  style={{ backgroundColor: item.bg }}
                  aria-hidden="true"
                >
                  {item.icon}
                </div>
                <h3 className="saas-solution-title">{item.title}</h3>
                <p className="saas-solution-desc">{item.desc}</p>
                <span className="saas-solution-rec">{item.rec}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      {featured.length > 0 ? (
        <section className="saas-section">
          <div className="saas-section-inner">
            <div className="saas-section-head-row">
              <div>
                <h2 className="saas-section-h2">热门爆款互动模板</h2>
                <p className="saas-section-sub">
                  点击即可进入实时换皮体验台，支持自定义皮肤与一键发布上线
                </p>
              </div>
              <button
                type="button"
                className="app-btn app-btn-secondary"
                onClick={() => props.onNavigate("gallery")}
              >
                进入模板广场查看全部 <ArrowRight size={15} strokeWidth={2.2} style={{ display: "inline", verticalAlign: "-3px", marginLeft: 2 }} />
              </button>
            </div>

            <div className="app-card-grid">
              {featured.map((activity) => {
                const visual = resolveActivityVisualMeta(activity);
                return (
                  <article className="app-activity-card" key={activity.activityId}>
                    <div className="saas-phone-statusbar">
                      <span>9:41</span>
                      <span className="saas-phone-statusbar-title">
                        {activity.title.split(" · ")[0]}
                      </span>
                      <span>•••</span>
                    </div>
                    <div
                      className="saas-card-cover"
                      style={{ backgroundColor: visual.fallbackBg }}
                    >
                      <img
                        className="saas-card-cover-img"
                        src={visual.coverUrl}
                        alt={activity.title}
                        loading="lazy"
                      />
                      <span className="saas-card-engine-pill">
                        {visual.engineTag}
                      </span>
                      <div className="saas-card-hover-cta">
                        <button
                          type="button"
                          className="app-card-open-btn"
                          onClick={() =>
                            props.onSelectActivity(activity.activityId)
                          }
                        >
                          0 元免费体验 / 换皮
                        </button>
                      </div>
                    </div>
                    <div className="app-card-body">
                      <h3 className="app-card-title">{activity.title}</h3>
                      <div className="app-card-meta-row">
                        <span>
                          {activity.prizeCount} 项奖品 · {visual.featureNote}
                        </span>
                        <span className="app-card-heat" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <Flame size={13} strokeWidth={2.2} />
                          {visual.heatLabel}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section className="saas-cta-band">
        <div className="saas-cta-band-inner">
          <div>
            <h2 style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 800 }}>
              准备好打造下一场刷屏级 H5 互动营销活动了吗？
            </h2>
            <p style={{ margin: 0, fontSize: 14, opacity: 0.9 }}>
              无需研发排期 · {engineCount} 大引擎即选即用 · 首屏 JS 包体 &lt; 150KB 极速秒开
            </p>
          </div>
          <button
            type="button"
            className="saas-cta-white-btn"
            onClick={() => props.onNavigate("gallery")}
          >
            立即 0 元免费创建 <ArrowRight size={15} strokeWidth={2.2} style={{ display: "inline", verticalAlign: "-3px", marginLeft: 2 }} />
          </button>
        </div>
      </section>
    </div>
  );
}
