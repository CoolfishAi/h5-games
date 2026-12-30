import { useState } from "react";
import { Check } from "lucide-react";
import type { WorkbenchView } from "../saas-assets.js";

export interface PricingPageProps {
  readonly onNavigate: (view: WorkbenchView) => void;
}

type BillingCycle = "annual" | "monthly";

interface PricingTier {
  readonly name: string;
  readonly desc: string;
  readonly annualPrice: string;
  readonly annualUnit: string;
  readonly monthlyPrice: string;
  readonly monthlyUnit: string;
  readonly cta: string;
  readonly featured: boolean;
  readonly features: readonly string[];
}

const TIERS: readonly PricingTier[] = [
  {
    name: "免费体验版",
    desc: "适合个人测试、方案选型与内部演示验证",
    annualPrice: "¥0",
    annualUnit: "/ 永久免费",
    monthlyPrice: "¥0",
    monthlyUnit: "/ 永久免费",
    cta: "立即免费创建",
    featured: false,
    features: [
      "同时在线 2 场演示活动",
      "体验全量 5 大互动游戏引擎",
      "基础换皮预览与默认模板",
      "每日 500 UV 流量配额",
      "社区文档与工单支持",
    ],
  },
  {
    name: "营销标准版",
    desc: "适合中小企业日常节日促销、抽奖与留资获客",
    annualPrice: "¥1,299",
    annualUnit: "/ 年",
    monthlyPrice: "¥139",
    monthlyUnit: "/ 月",
    cta: "立即开通标准版",
    featured: false,
    features: [
      "同时在线 10 场互动营销活动",
      "去品牌水印 + 自定义活动域名",
      "留资表单导出与兑换码核销台",
      "支持大转盘 / 红包雨 / 盲盒等模板",
      "7×12 小时在线技术支持",
    ],
  },
  {
    name: "企业旗舰版",
    desc: "适合中大型品牌、连锁门店与高并发企微裂变活动",
    annualPrice: "¥3,699",
    annualUnit: "/ 年",
    monthlyPrice: "¥389",
    monthlyUnit: "/ 月",
    cta: "立即升级旗舰版",
    featured: true,
    features: [
      "不限上线活动数量与并发 UV",
      "5 大引擎全量开放 + 实时换皮",
      "企微 / 微信深度授权与防刷风控",
      "多门店核销员权限与 API 对接",
      "专属客户成功顾问 1v1 响应",
    ],
  },
  {
    name: "私有化定制版",
    desc: "适合金融政企、大型集团独立部署与源码二开",
    annualPrice: "联系顾问",
    annualUnit: "按需报价",
    monthlyPrice: "联系顾问",
    monthlyUnit: "按需报价",
    cta: "预约架构师咨询",
    featured: false,
    features: [
      "源码级引擎扩展与自定义玩法",
      "PostgreSQL + Redis 独立集群部署",
      "企业微信 / SSO 内部鉴权集成",
      "专属视觉美术与活动定制包",
      "99.99% SLA 保障与现场驻场",
    ],
  },
];

const MATRIX_ROWS = [
  [
    "互动游戏引擎（转盘/接物/竞答/九宫格/盲盒/刮刮乐）",
    "全量体验",
    "全量商用",
    "全量商用 + 新引擎优先",
    "源码级自研扩展",
  ],
  [
    "可视化实时换皮工作台 (postMessage 0ms 热更新)",
    "基础色值",
    "全槽位 + 自定义背景",
    "品牌主题包复用",
    "多租户品牌中心",
  ],
  [
    "抽奖并发与库存防超发 (PostgreSQL + Redis)",
    "500 UV/日",
    "10,000 UV/日",
    "不限 UV · 集群防刷",
    "独立集群专属 SLA",
  ],
  [
    "线下 / 客服兑换码核销台 (防重放原子校验)",
    "—",
    "单管理员核销",
    "多门店核销员权限",
    "对接企业 POS / CRM",
  ],
  [
    "开放 API、Webhook 回调与企业微信服务商集成",
    "—",
    "基础 Webhook",
    "全量 API + 企微 OAuth",
    "定制 SSO / 内网打通",
  ],
] as const;

const FAQS = [
  {
    q: "免费体验版生成的 H5 活动可以直接扫码在微信里打开吗？",
    a: "可以。免费体验版即包含完整 C 端 H5 独立打包入口（首屏 JS gzip < 150KB），支持手机微信与企微直接扫码体验抽奖、留资与核销闭环。",
  },
  {
    q: "双十一或春节大促期间突发高并发流量，库存会超发吗？",
    a: "不会。酷鱼互动底层基于 Redis 原子预占 + PostgreSQL 事务最终收敛协议，即便发生网络重试或进程中断也不会出现奖品超发或库存泄漏。",
  },
  {
    q: "如何把一个已有引擎换皮成我们自己品牌的节日活动？",
    a: "在「活动体验与换皮调试台」中通过纯 JSON 配置或右侧皮肤抽屉实时修改主色、背景图与文案，无需修改任何引擎代码即可一键派生新活动。",
  },
  {
    q: "支持开具增值税专用发票与对公签约吗？",
    a: "支持。营销标准版、企业旗舰版及私有化定制版均支持企业对公转账、正规软件服务类增值税专票及正式电子/纸质合同签约。",
  },
] as const;

export function PricingPage(props: PricingPageProps) {
  const [cycle, setCycle] = useState<BillingCycle>("annual");

  return (
    <div className="saas-page-wrap">
      <section
        className="saas-section"
        style={{
          background: "linear-gradient(180deg, #EFF6FF 0%, #F3F4F8 100%)",
          paddingBottom: 32,
        }}
      >
        <div className="saas-section-inner">
          <div className="saas-section-head-center">
            <h1 className="saas-section-h2" style={{ fontSize: 34 }}>
              透明灵活的企业级 SaaS 版本方案
            </h1>
            <p className="saas-section-sub">
              0 元起步体验全量 5 大引擎，随业务增长平滑升级至高并发防刷与私有化部署
            </p>
            <div className="saas-billing-toggle" role="group" aria-label="计费周期">
              <button
                type="button"
                className={`saas-billing-btn${cycle === "annual" ? " saas-billing-btn-active" : ""}`}
                onClick={() => setCycle("annual")}
              >
                <span>按年付费</span>
                <span className="saas-save-pill">立省 20%</span>
              </button>
              <button
                type="button"
                className={`saas-billing-btn${cycle === "monthly" ? " saas-billing-btn-active" : ""}`}
                onClick={() => setCycle("monthly")}
              >
                按月付费
              </button>
            </div>
          </div>

          <div className="saas-pricing-grid">
            {TIERS.map((tier) => (
              <article
                key={tier.name}
                className={`saas-pricing-card${tier.featured ? " saas-pricing-card-featured" : ""}`}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                    {tier.name}
                  </h2>
                  {tier.featured ? (
                    <span
                      style={{
                        background: "var(--color-brand-primary)",
                        color: "#FFFFFF",
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: 999,
                      }}
                    >
                      最受欢迎
                    </span>
                  ) : null}
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-secondary)" }}>
                  {tier.desc}
                </p>
                <div>
                  <span className="saas-price-val">
                    {cycle === "annual" ? tier.annualPrice : tier.monthlyPrice}
                  </span>
                  <span className="saas-price-unit">
                    {cycle === "annual" ? tier.annualUnit : tier.monthlyUnit}
                  </span>
                </div>
                <button
                  type="button"
                  className={`app-btn app-btn-full app-btn-pill ${tier.featured ? "app-btn-primary" : "app-btn-secondary"}`}
                  onClick={() => props.onNavigate("gallery")}
                >
                  {tier.cta}
                </button>
                <ul className="saas-pricing-feats">
                  {tier.features.map((feat) => (
                    <li key={feat} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <Check size={14} strokeWidth={2.5} color="#10b981" style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="saas-section" style={{ paddingTop: 12 }}>
        <div className="saas-section-inner">
          <div className="saas-matrix-table-wrap">
            <table className="saas-matrix-table">
              <thead>
                <tr>
                  <th>核心能力对比矩阵</th>
                  <th>免费体验版</th>
                  <th>营销标准版</th>
                  <th style={{ color: "var(--color-brand-primary)" }}>
                    企业旗舰版 (推荐)
                  </th>
                  <th>私有化定制版</th>
                </tr>
              </thead>
              <tbody>
                {MATRIX_ROWS.map((row) => (
                  <tr key={row[0]}>
                    <td style={{ fontWeight: 700 }}>{row[0]}</td>
                    <td>{row[1]}</td>
                    <td>{row[2]}</td>
                    <td
                      style={{
                        color: "var(--color-brand-primary)",
                        fontWeight: 700,
                      }}
                    >
                      {row[3]}
                    </td>
                    <td>{row[4]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="saas-section-h2" style={{ fontSize: 22, marginBottom: 18 }}>
              常见购买与部署问题 (FAQ)
            </h2>
            <div className="saas-faq-grid">
              {FAQS.map((item) => (
                <article className="saas-faq-card" key={item.q}>
                  <h3 className="saas-faq-q">{item.q}</h3>
                  <p className="saas-faq-a">{item.a}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
