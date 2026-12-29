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
    accentColor: "#f59e0b",
    themeBgTop: "#9f1239",
    themeBgBottom: "#4c0519",
    rimColor: "#9b1c1c",
    pointerColor: "#fbbf24",
    centerButtonText: "开始抽奖",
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

export function createSeedActivities(): readonly ActivitySnapshot[] {
  return [
    SPRING_WHEEL_ACTIVITY,
    REDPACKET_RAIN_ACTIVITY,
    MIDAUTUMN_MOONCAKE_ACTIVITY,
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
  ];
}
