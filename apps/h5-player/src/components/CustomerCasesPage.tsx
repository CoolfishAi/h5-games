import { useState } from "react";
import { ArrowRight, Star } from "lucide-react";
import { parseActivityId, type ActivityId } from "@h5-games/contract";
import { assetUrl } from "../asset-url.js";

export interface CustomerCasesPageProps {
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

interface CaseStudyItem {
  readonly id: string;
  readonly industry: string;
  readonly tag: string;
  readonly title: string;
  readonly desc: string;
  readonly metric1Val: string;
  readonly metric1Key: string;
  readonly metric2Val: string;
  readonly metric2Key: string;
  readonly engine: string;
  readonly coverUrl: string;
  readonly activityId: ActivityId;
}

const INDUSTRIES = [
  "全部行业",
  "茶饮烘焙",
  "潮玩美妆",
  "金融科普",
  "零售商超",
  "企微私域",
] as const;

const CASE_STUDIES: readonly CaseStudyItem[] = [
  {
    id: "case-mooncake",
    industry: "茶饮烘焙",
    tag: "茶饮烘焙 · 节日营销",
    title: "国风新茶饮 · 中秋月饼雨 7 天拉新 9.2 万",
    desc: "复用 falling-catch 接物引擎零代码换皮，满 50 分解锁抽奖并直连门店兑换码核销。",
    metric1Val: "92,400+",
    metric1Key: "活动参与人次",
    metric2Val: "41.8%",
    metric2Key: "门店到店核销率",
    engine: "引擎：falling-catch",
    coverUrl: assetUrl("/assets/saas/cover-midautumn-mooncake.jpg"),
    activityId: parseActivityId("act-midautumn-mooncake"),
  },
  {
    id: "case-blindbox",
    industry: "潮玩美妆",
    tag: "潮玩美妆 · 电商引流",
    title: "潮玩集合店 · 神秘盲盒翻牌促单转化 28%",
    desc: "采用 grid-lottery 盲盒双形态，每日 5 次免费开盒叠加限量手办留资表单，引爆社群分享。",
    metric1Val: "114,000+",
    metric1Key: "盲盒拆盒次数",
    metric2Val: "28.4%",
    metric2Key: "商城加购转化",
    engine: "引擎：grid-lottery",
    coverUrl: assetUrl("/assets/saas/cover-mystery-blindbox.jpg"),
    activityId: parseActivityId("act-mystery-blindbox"),
  },
  {
    id: "case-quiz",
    industry: "金融科普",
    tag: "金融科普 · 品牌传播",
    title: "城商行消保月 · 知识竞答闯关破 14 万次",
    desc: "基于 quiz-standard 限时答题连击引擎，满 75 分解锁美式咖啡券，兼具寓教于乐与精准留资。",
    metric1Val: "142,800+",
    metric1Key: "完整完赛局数",
    metric2Val: "83.5%",
    metric2Key: "5 题完答率",
    engine: "引擎：quiz-standard",
    coverUrl: assetUrl("/assets/saas/cover-knowledge-quiz.jpg"),
    activityId: parseActivityId("act-knowledge-quiz"),
  },
  {
    id: "case-redpacket",
    industry: "零售商超",
    tag: "零售商超 · 周年庆典",
    title: "区域连锁商超 · 15 秒天降红包雨峰值抗压",
    desc: "整点红包雨秒杀叠加 Redis 原子库存预占，单分钟 1.2 万并发零超发、零错账。",
    metric1Val: "218,000+",
    metric1Key: "峰值参与 UV",
    metric2Val: "0 误差",
    metric2Key: "高并发库存一致",
    engine: "引擎：falling-catch",
    coverUrl: assetUrl("/assets/saas/cover-redpacket-rain.jpg"),
    activityId: parseActivityId("act-redpacket-rain"),
  },
  {
    id: "case-scratch",
    industry: "零售商超",
    tag: "购物中心 · 会员核销",
    title: "城市综合体 · 幸运刮刮乐触控引流到店",
    desc: "Canvas 2D 金属银箔手势刮奖体验逼真，刮开超 42% 自动弹出电影通兑码，核销台 42ms 核验。",
    metric1Val: "68,500+",
    metric1Key: "刮卡参与人次",
    metric2Val: "52.1%",
    metric2Key: "影院商圈核销率",
    engine: "引擎：scratch-card",
    coverUrl: assetUrl("/assets/saas/cover-lucky-scratch.jpg"),
    activityId: parseActivityId("act-lucky-scratch"),
  },
  {
    id: "case-checkin",
    industry: "企微私域",
    tag: "企微私域 · 活跃留存",
    title: "母婴连锁品牌 · 企微每日打卡复购留存",
    desc: "无缝嵌入企业微信侧边栏与社群菜单，每日零点自动重置配额，7 日留存率提升 2.6 倍。",
    metric1Val: "2.6×",
    metric1Key: "7 日活跃留存",
    metric2Val: "36,200+",
    metric2Key: "企微企客沉淀",
    engine: "方案：企微打卡",
    coverUrl: assetUrl("/assets/saas/cover-brand-checkin.jpg"),
    activityId: parseActivityId("act-spring-wheel"),
  },
];

export function CustomerCasesPage(props: CustomerCasesPageProps) {
  const [selectedIndustry, setSelectedIndustry] = useState<string>("全部行业");

  const filteredCases =
    selectedIndustry === "全部行业"
      ? CASE_STUDIES
      : CASE_STUDIES.filter((item) => item.industry === selectedIndustry);

  return (
    <div className="saas-page-wrap">
      <section
        className="saas-section saas-section-white"
        style={{
          paddingTop: 48,
          paddingBottom: 32,
          borderBottom: "1px solid var(--color-border-default)",
        }}
      >
        <div className="saas-section-inner">
          <div className="saas-section-head-center">
            <h1 className="saas-section-h2" style={{ fontSize: 32 }}>
              50,000+ 品牌正在使用酷鱼互动实现爆发增长
            </h1>
            <p className="saas-section-sub">
              覆盖新茶饮、零售商超、潮玩美妆、金融科普与企微私域，每一场活动均可一键复用同款模板
            </p>
            <div className="saas-chip-row" style={{ marginTop: 10 }}>
              {INDUSTRIES.map((industry) => (
                <button
                  type="button"
                  key={industry}
                  className={`saas-filter-chip${selectedIndustry === industry ? " saas-filter-chip-active" : ""}`}
                  onClick={() => setSelectedIndustry(industry)}
                >
                  {industry}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="saas-section" style={{ paddingTop: 36 }}>
        <div className="saas-section-inner">
          <article className="saas-spotlight-card">
            <div className="saas-spotlight-media">
              <img
                src={assetUrl("/assets/saas/prize-giftbox-hero.jpg")}
                alt="连锁咖啡品牌春季大转盘案例"
              />
            </div>
            <div className="saas-spotlight-body">
              <span className="app-desk-kicker" style={{ alignSelf: "flex-start", marginBottom: 0, display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Star size={13} strokeWidth={2.4} fill="currentColor" aria-hidden="true" />
                标杆案例 · 连锁现磨咖啡春季大促
              </span>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
                某知名连锁咖啡品牌：春季大转盘 7 天裂变 18.6 万新客
              </h2>
              <p className="saas-solution-desc" style={{ fontSize: 14 }}>
                使用酷鱼互动 wheel-lottery 大转盘引擎，零代码换皮品牌红金视觉，通过「瑞幸风味咖啡兑换码
                + 线下门店核销台」闭环发放 5 万杯饮品券，到店复购率较常规发券提升 3.4 倍。
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 32 }}>
                <div>
                  <div className="saas-trust-val">186,400+</div>
                  <div className="saas-trust-lbl">7 日累计参与 UV</div>
                </div>
                <div>
                  <div className="saas-trust-val">44.2%</div>
                  <div className="saas-trust-lbl">门店核销转化率</div>
                </div>
                <div>
                  <div className="saas-trust-val">3.4×</div>
                  <div className="saas-trust-lbl">私域企微留存提升</div>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  className="app-btn app-btn-primary"
                  onClick={() =>
                    props.onSelectActivity(parseActivityId("act-spring-wheel"))
                  }
                >
                  一键复用「幸运大转盘」同款模板 <ArrowRight size={15} strokeWidth={2.2} style={{ display: "inline", verticalAlign: "-3px", marginLeft: 2 }} />
                </button>
              </div>
            </div>
          </article>

          <div className="saas-cases-grid">
            {filteredCases.map((item) => (
              <article className="saas-case-card" key={item.id}>
                <div className="saas-case-cover">
                  <img src={item.coverUrl} alt={item.title} loading="lazy" />
                  <span className="saas-case-ind">{item.tag}</span>
                </div>
                <div className="saas-case-body">
                  <h3 className="saas-solution-title" style={{ fontSize: 15 }}>
                    {item.title}
                  </h3>
                  <p className="saas-solution-desc">{item.desc}</p>
                  <div className="saas-case-metrics">
                    <div className="saas-case-metric-box">
                      <div className="saas-case-metric-val">
                        {item.metric1Val}
                      </div>
                      <div className="saas-case-metric-key">
                        {item.metric1Key}
                      </div>
                    </div>
                    <div className="saas-case-metric-box">
                      <div className="saas-case-metric-val">
                        {item.metric2Val}
                      </div>
                      <div className="saas-case-metric-key">
                        {item.metric2Key}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      marginTop: "auto",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: "var(--color-text-muted)" }}>
                      {item.engine}
                    </span>
                    <button
                      type="button"
                      className="saas-footer-link-btn"
                      style={{
                        color: "var(--color-brand-primary)",
                        fontWeight: 700,
                      }}
                      onClick={() => props.onSelectActivity(item.activityId)}
                    >
                      复用同款模板 <ArrowRight size={13} strokeWidth={2.3} style={{ display: "inline", verticalAlign: "-2px", marginLeft: 2 }} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
