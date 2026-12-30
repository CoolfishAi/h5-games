import {
  ActivitySnapshotSchema,
  IsoDateTimeSchema,
  ParticipantIdSchema,
  type ActivityId,
  type ActivitySnapshot,
  type IsoDateTime,
  type ParticipantId,
} from "@h5-games/contract";

export interface SeedLeaderboardRecord {
  readonly activityId: ActivityId;
  readonly participantId: ParticipantId;
  readonly displayName: string;
  readonly score: number;
  readonly achievedAt: IsoDateTime;
}

function makeBadgeSvgDataUrl(input: {
  readonly bg: string;
  readonly accent: string;
  readonly glyph: string;
}): string {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">`,
    `<rect width="120" height="120" rx="24" fill="${input.bg}"/>`,
    `<circle cx="60" cy="60" r="44" fill="${input.accent}" opacity="0.22"/>`,
    `<text x="60" y="72" text-anchor="middle" font-size="38" font-family="sans-serif" fill="#ffffff" font-weight="700">${input.glyph}</text>`,
    `</svg>`,
  ].join("");
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SPRING_WHEEL_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-spring-wheel",
  title: "幸运大转盘 · 春季福利",
  subtitle: "每日5次抽奖机会，定制礼盒与瑞幸咖啡券等你赢",
  engineId: "wheel-lottery",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    themePrimary: "#e11d48",
    themeSecondary: "#f59e0b",
    themeBgTop: "#9f1239",
    themeBgBottom: "#4c0519",
    pointerColor: "#fbbf24",
    buttonLabel: "开始抽奖",
    bgImage: "/assets/nano-banana/wheel-spring-bg.jpg",
  },
  rules: {
    maxPlaysPerDay: 5,
    rulesText: [
      "每人每日可参与抽奖 5 次，次日零点自动重置机会。",
      "抽中实物礼盒或VIP体验卡请及时填写领奖信息，工作人员将在3个工作日内联系发放。",
      "抽中电子兑换码请在有效期内出示核销，每个兑换码仅限使用一次。",
      "系统具备防刷校验机制，如发现异常行为将取消中奖资格。",
    ],
  },
  share: {
    title: "幸运大转盘 · 春季福利",
    description: "每日5次免费转盘，定制礼盒与咖啡券等你来抽！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#e11d48",
      accent: "#fde047",
      glyph: "福",
    }),
  },
  prizes: [
    {
      prizeId: "prize-giftbox",
      kind: "lead_capture",
      name: "一等奖 定制礼盒",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#be123c",
        accent: "#fbbf24",
        glyph: "礼",
      }),
      weight: 8,
      totalStock: 3,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-coffee",
      kind: "redeem_code",
      name: "二等奖 瑞幸咖啡券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#0369a1",
        accent: "#38bdf8",
        glyph: "咖",
      }),
      weight: 22,
      totalStock: 15,
      instructions: "凭兑换码到咖啡核销台或门店出示领取",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-voucher",
      kind: "redeem_code",
      name: "三等奖 50元代金券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#d97706",
        accent: "#fde68a",
        glyph: "券",
      }),
      weight: 28,
      totalStock: 30,
      instructions: "商城结算输入兑换码立减50元",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-vip",
      kind: "lead_capture",
      name: "年度VIP体验卡",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#7c3aed",
        accent: "#ddd6fe",
        glyph: "V",
      }),
      weight: 12,
      totalStock: 10,
      requiredFields: ["name", "phone", "wechatId"],
    },
    {
      prizeId: "prize-miss-1",
      kind: "none",
      name: "谢谢参与",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#475569",
        accent: "#cbd5e1",
        glyph: "谢",
      }),
      weight: 15,
    },
    {
      prizeId: "prize-miss-2",
      kind: "none",
      name: "好运加倍",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#0f766e",
        accent: "#99f6e4",
        glyph: "运",
      }),
      weight: 15,
    },
  ],
  engineParams: {
    spinDurationMs: 3600,
    minSpins: 5,
  },
});

const REDPACKET_RAIN_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-redpacket-rain",
  title: "天降红包雨 · 15秒手速挑战",
  subtitle: "滑动聚宝袋接红包躲炸弹，满60分解锁抽奖",
  engineId: "falling-catch",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    themePrimary: "#e11d48",
    themeBgTop: "#7f1d1d",
    themeBgBottom: "#450a0a",
    catcherLabel: "聚宝袋",
    goodItemLabel: "红包",
    bonusItemLabel: "金元宝",
    hazardItemLabel: "炸弹",
    bgImage: "/assets/nano-banana/redpacket-rain-bg.jpg",
  },
  rules: {
    maxPlaysPerDay: 5,
    minScoreToDraw: 60,
    gameDurationSec: 15,
    rulesText: [
      "每局限时 15 秒，左右拖动聚宝袋接住掉落的红包与金元宝。",
      "接住红包得 10 分，接住金元宝得 25 分，碰到炸弹扣 15 分。",
      "单局得分达到 60 分及以上即可解锁一次即时抽奖，每人每日限玩 5 局。",
      "系统自动记录你的历史最高分参与排行榜角逐。",
    ],
  },
  share: {
    title: "天降红包雨 · 15秒手速挑战",
    description: "15秒接红包挑战，满60分马上抽鸿运好礼！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#dc2626",
      accent: "#facc15",
      glyph: "红",
    }),
  },
  prizes: [
    {
      prizeId: "prize-rp-luckybag",
      kind: "lead_capture",
      name: "鸿运实物福袋",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#b91c1c",
        accent: "#fcd34d",
        glyph: "袋",
      }),
      weight: 12,
      totalStock: 6,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-rp-cash20",
      kind: "redeem_code",
      name: "20元红包兑换券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#ea580c",
        accent: "#fed7aa",
        glyph: "20",
      }),
      weight: 30,
      totalStock: 25,
      instructions: "凭兑换码到福利中心核销立得20元抵用券",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-rp-milktea",
      kind: "redeem_code",
      name: "元气奶茶兑换券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#db2777",
        accent: "#fbcfe8",
        glyph: "茶",
      }),
      weight: 33,
      totalStock: 40,
      instructions: "凭兑换码到合作饮品门店出示核销",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-rp-miss",
      kind: "none",
      name: "再接再厉",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#475569",
        accent: "#cbd5e1",
        glyph: "加油",
      }),
      weight: 25,
    },
  ],
  engineParams: {
    goodPoints: 10,
    bonusPoints: 25,
    hazardPenalty: 15,
    spawnIntervalMs: 360,
  },
});

const MIDAUTUMN_MOONCAKE_ACTIVITY: ActivitySnapshot =
  ActivitySnapshotSchema.parse({
    activityId: "act-midautumn-mooncake",
    title: "中秋月饼雨 · 同内核换皮演示",
    subtitle: "同一接物内核零代码换皮，满50分抽中秋礼盒",
    engineId: "falling-catch",
    status: "active",
    startsAt: "2025-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: "#f59e0b",
      themeBgTop: "#1e1b4b",
      themeBgBottom: "#0f172a",
      catcherLabel: "玉兔篮",
      goodItemLabel: "月饼",
      bonusItemLabel: "金桂",
      hazardItemLabel: "乌云",
      bgImage: "/assets/nano-banana/midautumn-mooncake-bg.jpg",
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: 15,
      rulesText: [
        "每局限时 15 秒，移动玉兔篮接住月饼与金桂，避开乌云。",
        "单局达到 50 分即可解锁中秋抽奖，每人每日限玩 5 次。",
        "本模板与天降红包雨共享 falling-catch 核心引擎，仅通过皮肤与规则配置完成主题切换。",
      ],
    },
    share: {
      title: "中秋月饼雨 · 花好月圆",
      description: "移动玉兔篮接月饼赢取中秋定制礼盒！",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#312e81",
        accent: "#f59e0b",
        glyph: "月",
      }),
    },
    prizes: [
      {
        prizeId: "prize-ma-giftbox",
        kind: "lead_capture",
        name: "中秋定制月饼礼盒",
        imageUrl: makeBadgeSvgDataUrl({
          bg: "#b45309",
          accent: "#fde68a",
          glyph: "饼",
        }),
        weight: 12,
        totalStock: 6,
        requiredFields: ["name", "phone", "address"],
      },
      {
        prizeId: "prize-ma-oolong",
        kind: "redeem_code",
        name: "桂花乌龙品鉴券",
        imageUrl: makeBadgeSvgDataUrl({
          bg: "#0f766e",
          accent: "#99f6e4",
          glyph: "桂",
        }),
        weight: 33,
        totalStock: 30,
        instructions: "凭兑换码到茶饮合作门店核销领取桂花乌龙一杯",
        expiresAt: "2027-12-31T23:59:59+08:00",
      },
      {
        prizeId: "prize-ma-coupon30",
        kind: "redeem_code",
        name: "中秋30元满减券",
        imageUrl: makeBadgeSvgDataUrl({
          bg: "#4338ca",
          accent: "#c7d2fe",
          glyph: "30",
        }),
        weight: 30,
        totalStock: 40,
        instructions: "商城下单满100元输入兑换码立减30元",
        expiresAt: "2027-12-31T23:59:59+08:00",
      },
      {
        prizeId: "prize-ma-miss",
        kind: "none",
        name: "花好月圆",
        imageUrl: makeBadgeSvgDataUrl({
          bg: "#334155",
          accent: "#94a3b8",
          glyph: "圆",
        }),
        weight: 25,
      },
    ],
    engineParams: {
      goodPoints: 10,
      bonusPoints: 25,
      hazardPenalty: 15,
      spawnIntervalMs: 380,
    },
  });

const KNOWLEDGE_QUIZ_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-knowledge-quiz",
  title: "知识竞答闯关 · 答题赢好礼",
  subtitle: "连对叠加连击奖励，满75分立即解锁福利抽奖",
  engineId: "quiz-standard",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    themePrimary: "#2563eb",
    themeSecondary: "#f59e0b",
    themeBgTop: "#1e3a8a",
    themeBgBottom: "#0f172a",
    cardBg: "#ffffff",
    badgeText: "限时知识闯关",
    bgImage: "/assets/nano-banana/quiz-arena-bg.jpg",
  },
  rules: {
    maxPlaysPerDay: 5,
    minScoreToDraw: 75,
    gameDurationSec: 45,
    rulesText: [
      "共 5 道趣味单选题，每答对 1 题得 25 分，连续答对触发连击加分。",
      "单局得分达到 75 分即可解锁一次幸运抽奖，高分同步计入排行榜。",
      "实物奖品需填写联系信息，电子券码支持核销台一次性核销。",
    ],
  },
  share: {
    title: "知识竞答闯关 · 答题赢好礼",
    description: "5道题测测你的知识段位，满75分立刻抽咖啡券与定制周边！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#2563eb",
      accent: "#93c5fd",
      glyph: "答",
    }),
  },
  prizes: [
    {
      prizeId: "prize-quiz-merch",
      kind: "lead_capture",
      name: "状元定制文创礼盒",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#1d4ed8",
        accent: "#fde68a",
        glyph: "魁",
      }),
      weight: 12,
      totalStock: 8,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-quiz-coffee",
      kind: "redeem_code",
      name: "学霸美式兑换码",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#0f766e",
        accent: "#99f6e4",
        glyph: "咖",
      }),
      weight: 38,
      totalStock: 35,
      instructions: "凭兑换码到门店或核销台领取现磨咖啡一杯",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-quiz-miss",
      kind: "none",
      name: "再接再厉",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#475569",
        accent: "#cbd5e1",
        glyph: "赞",
      }),
      weight: 50,
    },
  ],
  engineParams: {
    pointsPerCorrect: 25,
    streakBonus: 5,
    feedbackDelayMs: 650,
  },
});

const NINE_GRID_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-nine-grid",
  title: "幸运九宫格 · 好礼连连抽",
  subtitle: "跑马灯精准落点，点击中间按钮即刻开抽",
  engineId: "grid-lottery",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    primaryColor: "#dc2626",
    accentColor: "#fbbf24",
    cellBg: "#fff7ed",
    activeGlowColor: "#f59e0b",
    centerButtonText: "立即抽奖",
    bgImage: "/assets/nano-banana/nine-grid-carnival-bg.jpg",
    themeBgTop: "#991b1b",
    themeBgBottom: "#450a0a",
  },
  rules: {
    maxPlaysPerDay: 5,
    rulesText: [
      "点击九宫格中央按钮启动跑马灯抽奖，中奖结果由服务端实时计算。",
      "每日享有 5 次抽奖机会，中奖兑换码可于核销台一次性核销。",
    ],
  },
  share: {
    title: "幸运九宫格 · 好礼连连抽",
    description: "九宫格跑马灯开抽，蓝牙耳机、星巴克券等你赢！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#dc2626",
      accent: "#fde047",
      glyph: "九",
    }),
  },
  prizes: [
    {
      prizeId: "prize-grid-earbud",
      kind: "lead_capture",
      name: "降噪蓝牙耳机",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#b91c1c",
        accent: "#fde68a",
        glyph: "耳",
      }),
      weight: 8,
      totalStock: 4,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-grid-tea",
      kind: "redeem_code",
      name: "霸王茶姬券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#047857",
        accent: "#a7f3d0",
        glyph: "茶",
      }),
      weight: 28,
      totalStock: 25,
      instructions: "凭兑换码到门店或核销台领取饮品一杯",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-grid-coupon",
      kind: "redeem_code",
      name: "20元立减券",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#d97706",
        accent: "#fef08a",
        glyph: "券",
      }),
      weight: 32,
      totalStock: 40,
      instructions: "下单立减20元，核销台或商城通用",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-grid-vip",
      kind: "lead_capture",
      name: "季度黑金会员",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#6d28d9",
        accent: "#ddd6fe",
        glyph: "黑",
      }),
      weight: 12,
      totalStock: 10,
      requiredFields: ["name", "phone", "wechatId"],
    },
    {
      prizeId: "prize-grid-miss",
      kind: "none",
      name: "谢谢参与",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#475569",
        accent: "#cbd5e1",
        glyph: "福",
      }),
      weight: 20,
    },
  ],
  engineParams: {
    variant: "nine_grid",
  },
});

const MYSTERY_BLINDBOX_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-mystery-blindbox",
  title: "盲盒拆惊喜 · 同内核双形态",
  subtitle: "复用 grid-lottery 引擎盲盒模式，任选神秘礼盒翻牌揭晓",
  engineId: "grid-lottery",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    primaryColor: "#7c3aed",
    accentColor: "#f472b6",
    cellBg: "#2e1065",
    activeGlowColor: "#facc15",
    centerButtonText: "随机拆盒",
    boxImage: "/assets/nano-banana/blindbox-cube-tile.jpg",
    bgImage: "/assets/nano-banana/blindbox-popart-bg.jpg",
    themeBgTop: "#3b0764",
    themeBgBottom: "#0f172a",
  },
  rules: {
    maxPlaysPerDay: 5,
    rulesText: [
      "点击任意神秘盲盒或下方按钮随机开盒，奖品由后端实时权威发放。",
      "本活动与九宫格共用同一引擎，仅通过 engineParams.variant 与皮肤配置切换形态。",
    ],
  },
  share: {
    title: "盲盒拆惊喜 · 同内核双形态",
    description: "9个神秘潮玩盲盒任你拆，限定手办与免单券隐藏其中！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#7c3aed",
      accent: "#f472b6",
      glyph: "盒",
    }),
  },
  prizes: [
    {
      prizeId: "prize-box-figure",
      kind: "lead_capture",
      name: "隐藏款潮玩手办",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#6d28d9",
        accent: "#facc15",
        glyph: "藏",
      }),
      weight: 10,
      totalStock: 5,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-box-free",
      kind: "redeem_code",
      name: "饮品免单兑换码",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#db2777",
        accent: "#fbcfe8",
        glyph: "免",
      }),
      weight: 35,
      totalStock: 30,
      instructions: "凭兑换码到门店或核销台免费兑换任意饮品",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-box-miss",
      kind: "none",
      name: "心想事成",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#334155",
        accent: "#94a3b8",
        glyph: "星",
      }),
      weight: 55,
    },
  ],
  engineParams: {
    variant: "blind_box",
  },
});

const LUCKY_SCRATCH_ACTIVITY: ActivitySnapshot = ActivitySnapshotSchema.parse({
  activityId: "act-lucky-scratch",
  title: "幸运刮刮乐 · 刮出大奖",
  subtitle: "Canvas 2D 金属涂层触控刮奖，刮开超 42% 自动揭晓好礼",
  engineId: "scratch-card",
  status: "active",
  startsAt: "2025-01-01T00:00:00+08:00",
  endsAt: "2028-12-31T23:59:59+08:00",
  skin: {
    primaryColor: "#d97706",
    accentColor: "#fde047",
    foilColor: "#94a3b8",
    foilText: "滑动刮开涂层赢大奖",
    foilImage: "/assets/nano-banana/scratch-foil-metallic.jpg",
    bgImage: "/assets/nano-banana/scratch-luxury-bg.jpg",
    themeBgTop: "#7c2d12",
    themeBgBottom: "#1c1917",
  },
  rules: {
    maxPlaysPerDay: 5,
    rulesText: [
      "点击卡面或下方抽奖按钮锁定本局奖品后，用手指或鼠标涂抹刮开银色涂层。",
      "刮开面积超过 42% 或点击一键刮开按钮即刻揭晓结果并进入领奖流程。",
    ],
  },
  share: {
    title: "幸运刮刮乐 · 刮出大奖",
    description: "指尖轻刮赢现金抵用券与实体好礼，每日5张免费刮刮卡！",
    imageUrl: makeBadgeSvgDataUrl({
      bg: "#d97706",
      accent: "#fde047",
      glyph: "刮",
    }),
  },
  prizes: [
    {
      prizeId: "prize-scratch-gold",
      kind: "lead_capture",
      name: "头奖 定制保温杯礼盒",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#b45309",
        accent: "#fde68a",
        glyph: "金",
      }),
      weight: 12,
      totalStock: 6,
      requiredFields: ["name", "phone", "address"],
    },
    {
      prizeId: "prize-scratch-cinema",
      kind: "redeem_code",
      name: "双人电影通兑码",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#be123c",
        accent: "#fda4af",
        glyph: "影",
      }),
      weight: 38,
      totalStock: 30,
      instructions: "凭兑换码到合作影院或线上票务页兑换2张电影票",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
    {
      prizeId: "prize-scratch-miss",
      kind: "none",
      name: "好运就在下一张",
      imageUrl: makeBadgeSvgDataUrl({
        bg: "#475569",
        accent: "#cbd5e1",
        glyph: "运",
      }),
      weight: 50,
    },
  ],
  engineParams: {},
});

export function createSeedActivities(): readonly ActivitySnapshot[] {
  return [
    SPRING_WHEEL_ACTIVITY,
    REDPACKET_RAIN_ACTIVITY,
    MIDAUTUMN_MOONCAKE_ACTIVITY,
    KNOWLEDGE_QUIZ_ACTIVITY,
    NINE_GRID_ACTIVITY,
    MYSTERY_BLINDBOX_ACTIVITY,
    LUCKY_SCRATCH_ACTIVITY,
  ];
}

export function createSeedLeaderboard(): readonly SeedLeaderboardRecord[] {
  return [
    {
      activityId: REDPACKET_RAIN_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_player_01"),
      displayName: "手速王者小陈",
      score: 265,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T10:12:00+08:00"),
    },
    {
      activityId: REDPACKET_RAIN_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_player_02"),
      displayName: "锦鲤附体阿琳",
      score: 230,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T10:25:00+08:00"),
    },
    {
      activityId: REDPACKET_RAIN_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_player_03"),
      displayName: "红包收割机",
      score: 195,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T11:03:00+08:00"),
    },
    {
      activityId: REDPACKET_RAIN_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_player_04"),
      displayName: "好运连连周同学",
      score: 150,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T11:40:00+08:00"),
    },
    {
      activityId: REDPACKET_RAIN_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_player_05"),
      displayName: "摸鱼达人老王",
      score: 115,
      achievedAt: IsoDateTimeSchema.parse("2026-01-15T12:18:00+08:00"),
    },
    {
      activityId: MIDAUTUMN_MOONCAKE_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_moon_01"),
      displayName: "玉兔捕手",
      score: 210,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T09:30:00+08:00"),
    },
    {
      activityId: MIDAUTUMN_MOONCAKE_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_moon_02"),
      displayName: "广寒宫值班员",
      score: 175,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T10:05:00+08:00"),
    },
    {
      activityId: MIDAUTUMN_MOONCAKE_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_moon_03"),
      displayName: "五仁月饼爱好者",
      score: 130,
      achievedAt: IsoDateTimeSchema.parse("2026-01-16T11:20:00+08:00"),
    },
    {
      activityId: KNOWLEDGE_QUIZ_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_quiz_01"),
      displayName: "百科全书林同学",
      score: 175,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T09:15:00+08:00"),
    },
    {
      activityId: KNOWLEDGE_QUIZ_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_quiz_02"),
      displayName: "答题小能手",
      score: 140,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T10:08:00+08:00"),
    },
    {
      activityId: KNOWLEDGE_QUIZ_ACTIVITY.activityId,
      participantId: ParticipantIdSchema.parse("seed_quiz_03"),
      displayName: "冷静思考者",
      score: 105,
      achievedAt: IsoDateTimeSchema.parse("2026-01-17T11:42:00+08:00"),
    },
  ];
}
