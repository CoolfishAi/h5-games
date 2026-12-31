import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Banknote,
  Brain,
  Candy,
  CircleDot,
  Coins,
  Copy,
  Dices,
  Disc,
  Egg,
  Eye,
  Flame,
  Gamepad2,
  Gift,
  Grid2x2,
  Hammer,
  LayoutGrid,
  Layers,
  Link2,
  Music,
  Puzzle,
  ScrollText,
  Smartphone,
  Sparkles,
  Target,
  Ticket,
  Trophy,
  Zap,
} from "lucide-react";
import {
  parseActivityId,
  type ActivityId,
  type ActivitySummary,
} from "@h5-games/contract";
import { formatIsoDateTime, type GameRegistry } from "@h5-games/shell";
import {
  resolveActivityVisualMeta,
  SHOWCASE_EXTENSION_CARDS,
} from "../saas-assets.js";

export interface ActivityGalleryProps {
  readonly activities: readonly ActivitySummary[];
  readonly registry: GameRegistry;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onSelectActivity: (activityId: ActivityId) => void;
}

const CATEGORIES = [
  "全部",
  "节日",
  "活动抽奖",
  "裂变引流",
  "商业促销",
  "红包活动",
  "长期活动",
  "投票竞猜",
  "答题活动",
  "AR活动",
  "现场活动",
  "企微活动",
] as const;

const HOT_KEYWORDS = [
  "跳一跳",
  "翻翻乐",
  "拼图",
  "连连看",
  "找不同",
  "大转盘",
  "拆红包",
  "开宝箱",
  "黄金矿工",
  "捕鱼",
  "许愿树",
  "卡包",
  "点球",
  "戳气球",
  "见缝插针",
  "灯谜",
  "打砖块",
  "飙车",
  "叠叠乐",
  "打飞机",
  "成语",
  "舒尔特",
  "口算",
  "猜大小",
  "弹珠台",
  "切水果",
  "老虎机",
  "合成大西瓜",
  "桌球",
  "汉堡",
  "太鼓",
  "数独",
  "滑雪",
  "聚宝盆",
  "甜筒",
  "飞花令",
  "翻转棋",
  "推币机",
  "弹弓",
  "奶茶",
  "拉面",
  "麻将",
  "五子棋",
] as const;

const ENGINE_FILTERS = [
  { id: "all", label: "全部引擎", icon: null },
  { id: "prop-tap-lottery", label: "单道具互动抽奖", icon: Gift },
  { id: "coin-pusher", label: "霓虹推币机", icon: Coins },
  { id: "slingshot-star", label: "星际弹弓炮", icon: Target },
  { id: "curling-slide", label: "冰壶精准推", icon: CircleDot },
  { id: "boxing-punch", label: "热血拳击", icon: Flame },
  { id: "drone-delivery", label: "无人机空投", icon: ArrowUpRight },
  { id: "boba-shake", label: "波霸奶茶摇摇杯", icon: Candy },
  { id: "ramen-chef", label: "深夜拉面馆", icon: Flame },
  { id: "flower-bouquet", label: "春日花艺师", icon: Sparkles },
  { id: "claw-bbq", label: "夜市烧烤摊", icon: Flame },
  { id: "guitar-hero", label: "霓虹吉他手", icon: Music },
  { id: "hex-merge", label: "蜂巢六边合成", icon: Puzzle },
  { id: "park-escape", label: "停车场挪车王", icon: LayoutGrid },
  { id: "laser-mirror", label: "光束折射迷阵", icon: Zap },
  { id: "mahjong-pair", label: "国潮麻将连消", icon: Copy },
  { id: "gomoku-blitz", label: "极速五子棋", icon: Brain },
  { id: "ski-slalom", label: "极速滑雪", icon: Zap },
  { id: "surf-wave", label: "夏日冲浪", icon: ArrowUpRight },
  { id: "badminton-smash", label: "羽球扣杀", icon: Trophy },
  { id: "frog-cross", label: "青蛙跳荷叶", icon: Gamepad2 },
  { id: "cannon-blast", label: "彩虹大炮", icon: Target },
  { id: "icecream-scoop", label: "甜筒堆堆乐", icon: Candy },
  { id: "cake-decor", label: "烘焙裱花", icon: Gift },
  { id: "popcorn-pop", label: "爆米花狂欢", icon: Flame },
  { id: "luggage-pack", label: "行李箱打包", icon: Layers },
  { id: "dj-scratch", label: "电音打碟师", icon: Music },
  { id: "lights-out", label: "霓虹点灯", icon: Zap },
  { id: "reversi-blitz", label: "黑白翻转棋", icon: Grid2x2 },
  { id: "tangram-fit", label: "国潮七巧板", icon: Puzzle },
  { id: "word-link", label: "诗词飞花令", icon: ScrollText },
  { id: "chess-knight", label: "骑士夺宝", icon: Brain },
  { id: "capsule-vending", label: "盲盒贩卖机", icon: Layers },
  { id: "billiards-shot", label: "霓虹桌球", icon: CircleDot },
  { id: "skateboard-jump", label: "街头滑板", icon: Zap },
  { id: "pingpong-rally", label: "极速乒乓", icon: Target },
  { id: "melon-merge", label: "合成大西瓜", icon: Candy },
  { id: "baseball-homerun", label: "棒球全垒打", icon: Trophy },
  { id: "burger-stack", label: "汉堡叠叠乐", icon: Layers },
  { id: "coffee-latte", label: "咖啡拉花", icon: Sparkles },
  { id: "pizza-slice", label: "披萨分切师", icon: Disc },
  { id: "rhythm-drum", label: "国潮太鼓", icon: Music },
  { id: "cat-cafe", label: "喵星甜品屋", icon: Gift },
  { id: "sudoku-mini", label: "迷你数独", icon: Grid2x2 },
  { id: "nonogram-pic", label: "像素数织", icon: LayoutGrid },
  { id: "maze-runner", label: "霓虹迷宫", icon: Puzzle },
  { id: "pipe-connect", label: "光路管道", icon: Link2 },
  { id: "color-flood", label: "色彩漫延", icon: Brain },
  { id: "koi-pond", label: "锦鲤祈福池", icon: Sparkles },
  { id: "tarot-oracle", label: "星运塔罗", icon: Sparkles },
  { id: "lucky-envelope-wall", label: "锦鲤红包墙", icon: Gift },
  { id: "bubble-shooter", label: "泡泡龙消消", icon: CircleDot },
  { id: "flappy-bird", label: "飞跃管道", icon: ArrowUpRight },
  { id: "bowling-strike", label: "霓虹保龄球", icon: Target },
  { id: "golf-putt", label: "迷你高尔夫", icon: Target },
  { id: "hamster-run", label: "仓鼠快跑", icon: Zap },
  { id: "snake-feast", label: "贪吃蛇盛宴", icon: Gamepad2 },
  { id: "duck-shoot", label: "夜市打鸭子", icon: Target },
  { id: "ice-hockey", label: "桌面冰球", icon: Disc },
  { id: "sushi-conveyor", label: "回转寿司", icon: Coins },
  { id: "rocket-dodge", label: "火箭躲陨石", icon: Zap },
  { id: "simon-beats", label: "记忆节拍", icon: Music },
  { id: "cup-shuffle", label: "三杯猜球王", icon: Dices },
  { id: "stop-watch", label: "挑战十秒整", icon: Zap },
  { id: "word-scramble", label: "成语拼字乐", icon: ScrollText },
  { id: "emoji-equation", label: "符号速算王", icon: Brain },
  { id: "water-sort", label: "魔药倒水排序", icon: Layers },
  { id: "mines-sweep", label: "宝石避雷", icon: Grid2x2 },
  { id: "tetris-drop", label: "霓虹方块", icon: LayoutGrid },
  { id: "trash-sort", label: "环保分类", icon: Puzzle },
  { id: "flag-quiz", label: "世界地标", icon: Brain },
  { id: "jump-hop", label: "云端跳一跳", icon: ArrowUpRight },
  { id: "memory-match", label: "记忆翻翻乐", icon: Copy },
  { id: "sliding-puzzle", label: "极速九宫拼图", icon: Puzzle },
  { id: "link-match", label: "萌宠连连看", icon: Link2 },
  { id: "spot-odd", label: "火眼金睛找不同", icon: Eye },
  { id: "redpacket-grab", label: "开年拆红包", icon: Gift },
  { id: "treasure-chest", label: "深海开宝箱", icon: Sparkles },
  { id: "dart-wheel", label: "飞镖扎气球", icon: Target },
  { id: "gold-miner", label: "黄金矿工", icon: Coins },
  { id: "fishing-joy", label: "深海捕鱼", icon: Gamepad2 },
  { id: "wish-tree", label: "祈福许愿树", icon: Sparkles },
  { id: "lucky-card-pack", label: "拆星耀卡包", icon: Layers },
  { id: "penalty-kick", label: "绿茵点球", icon: Trophy },
  { id: "balloon-pop", label: "霓虹戳气球", icon: CircleDot },
  { id: "knife-hit", label: "见缝插针", icon: Zap },
  { id: "lantern-riddle", label: "元宵猜灯谜", icon: Flame },
  { id: "brick-breaker", label: "霓虹打砖块", icon: LayoutGrid },
  { id: "lane-racer", label: "极速飙车", icon: Zap },
  { id: "tower-stack", label: "摩天叠叠乐", icon: Layers },
  { id: "space-shooter", label: "星际打飞机", icon: Target },
  { id: "idiom-chain", label: "成语填字", icon: ScrollText },
  { id: "number-sprint", label: "舒尔特排数", icon: Grid2x2 },
  { id: "color-stroop", label: "颜色大作战", icon: Brain },
  { id: "math-blitz", label: "极速口算王", icon: Brain },
  { id: "lucky-guess", label: "趣味猜大小", icon: Dices },
  { id: "pinball-drop", label: "幸运弹珠台", icon: CircleDot },
  { id: "ring-toss", label: "庙会套圈圈", icon: Disc },
  { id: "fruit-slice", label: "疯狂切水果", icon: Zap },
  { id: "basketball-shot", label: "街头灌篮王", icon: Trophy },
  { id: "archery-target", label: "神箭手射靶", icon: Target },
  { id: "wheel-lottery", label: "幸运大转盘", icon: Dices },
  { id: "slot-machine", label: "幸运老虎机", icon: Coins },
  { id: "shake-gift", label: "摇一摇送礼", icon: Smartphone },
  { id: "fortune-stick", label: "幸运上上签", icon: ScrollText },
  { id: "dice-bobing", label: "博饼掷骰", icon: Dices },
  { id: "whack-mole", label: "欢乐打地鼠", icon: Hammer },
  { id: "money-count", label: "手速数钱", icon: Banknote },
  { id: "claw-crane", label: "欢乐娃娃机", icon: Gamepad2 },
  { id: "piano-tiles", label: "别踩白块儿", icon: Music },
  { id: "merge-2048", label: "2048 合成", icon: Grid2x2 },
  { id: "match-three", label: "疯狂消消乐", icon: Candy },
  { id: "golden-egg", label: "幸运砸金蛋", icon: Egg },
  { id: "flip-card", label: "好运翻牌", icon: Layers },
  { id: "gashapon", label: "幸运扭蛋机", icon: Sparkles },
  { id: "falling-catch", label: "接物红包雨", icon: Gift },
  { id: "quiz-standard", label: "知识竞答", icon: Brain },
  { id: "grid-lottery", label: "九宫格 / 盲盒", icon: LayoutGrid },
  { id: "scratch-card", label: "触控刮刮乐", icon: Ticket },
] as const;

export function ActivityGallery(props: ActivityGalleryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("全部");
  const [selectedEngine, setSelectedEngine] = useState<string>("all");

  const engineCount =
    props.registry.listEngineIds().length ||
    props.registry.listManifests().length;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return props.activities.filter((activity) => {
      const visual = resolveActivityVisualMeta(activity);
      if (selectedEngine !== "all" && activity.engineId !== selectedEngine) {
        return false;
      }
      if (
        selectedCategory !== "全部" &&
        visual.category !== selectedCategory
      ) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack =
          `${activity.title} ${activity.subtitle ?? ""} ${activity.activityId} ${visual.engineTag} ${visual.category}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    });
  }, [props.activities, selectedEngine, selectedCategory, normalizedQuery]);

  const filteredExtensions = useMemo(() => {
    if (selectedEngine !== "all") {
      return [];
    }
    return SHOWCASE_EXTENSION_CARDS.filter((card) => {
      if (selectedCategory !== "全部" && card.category !== selectedCategory) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack =
          `${card.title} ${card.engineTag} ${card.category} ${card.meta}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    });
  }, [selectedEngine, selectedCategory, normalizedQuery]);

  const totalVisible = filteredActivities.length + filteredExtensions.length;

  const resetFilters = (): void => {
    setSearchQuery("");
    setSelectedCategory("全部");
    setSelectedEngine("all");
  };

  return (
    <section className="saas-marketplace">
      {/* Coral-Pink to Tangerine Hero Search Banner */}
      <div className="saas-search-hero">
        <div className="saas-search-hero-inner">
          <span className="saas-hero-kicker">
            {engineCount} 大核心引擎 · 1 分钟零代码换皮上线 · PostgreSQL + Redis 真库闭环
          </span>
          <h1 className="saas-hero-title">
            海量 H5 互动营销游戏模板 · 0 元免费体验
          </h1>

          <form
            className="saas-search-capsule"
            onSubmit={(e) => e.preventDefault()}
          >
            <input
              type="search"
              className="saas-search-input"
              placeholder="搜索活动名称，如：大转盘、红包雨、盲盒、刮刮乐..."
              aria-label="搜索活动模板"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" className="saas-search-submit">
              搜索
            </button>
          </form>

          <div className="saas-hot-keywords">
            <span>热门搜索：</span>
            {HOT_KEYWORDS.map((kw) => (
              <button
                type="button"
                key={kw}
                className="saas-hot-kw-btn"
                onClick={() => {
                  setSelectedCategory("全部");
                  setSelectedEngine("all");
                  setSearchQuery(kw);
                }}
              >
                {kw}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky 12-Category Bar */}
      <div className="saas-category-bar" role="tablist" aria-label="营销分类筛选">
        <div className="saas-category-inner">
          {CATEGORIES.map((cat) => (
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              key={cat}
              className={`saas-cat-tab${selectedCategory === cat ? " saas-cat-tab-active" : ""}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="saas-marketplace-body">
        <div className="saas-subtoolbar">
          <div className="saas-chip-row" role="group" aria-label="引擎筛选">
            {ENGINE_FILTERS.map((eng) => {
              const Icon = eng.icon;
              return (
                <button
                  type="button"
                  key={eng.id}
                  className={`saas-filter-chip${selectedEngine === eng.id ? " saas-filter-chip-active" : ""}`}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                  onClick={() => setSelectedEngine(eng.id)}
                >
                  {Icon ? <Icon size={14} strokeWidth={2.1} aria-hidden="true" /> : null}
                  <span>
                    {eng.id === "all"
                      ? `${eng.label} (${props.activities.length + SHOWCASE_EXTENSION_CARDS.length})`
                      : eng.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="saas-sort-meta">
            <span className="saas-sort-active">综合排序</span>
            <span>最热使用</span>
            <span>最新上线</span>
          </div>
        </div>

        {props.loading ? (
          <div className="app-gallery-status">
            <div className="app-spinner" aria-hidden="true" />
            <p>正在拉取活动模板列表...</p>
          </div>
        ) : props.error ? (
          <div className="app-gallery-error">
            <h3 style={{ margin: 0 }}>未能连接活动服务端</h3>
            <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>
              {props.error}
            </p>
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={props.onRetry}
            >
              重新加载模板广场
            </button>
          </div>
        ) : totalVisible === 0 ? (
          <div className="app-gallery-status">
            <p style={{ margin: 0 }}>当前筛选条件下暂无匹配的活动模板。</p>
            <button
              type="button"
              className="app-btn app-btn-secondary"
              onClick={resetFilters}
            >
              清除筛选查看全部模板
            </button>
          </div>
        ) : (
          <div className="app-card-grid">
            {filteredActivities.map((activity) => {
              const manifest = props.registry.getManifest(activity.engineId);
              const visual = resolveActivityVisualMeta(activity);
              const label =
                manifest?.display?.badgeLabel ?? visual.engineTag;

              return (
                <article
                  className="app-activity-card"
                  data-testid={`activity-card-${activity.activityId}`}
                  key={activity.activityId}
                >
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
                      decoding="async"
                    />
                    <span className="saas-card-engine-pill">{label}</span>
                    <span className="saas-card-status-dot">
                      {activity.status === "active" ? "进行中" : activity.status}
                    </span>

                    <div className="saas-card-hover-cta">
                      <button
                        type="button"
                        className="app-card-open-btn"
                        data-testid={`activity-open-${activity.activityId}`}
                        onClick={() => props.onSelectActivity(activity.activityId)}
                      >
                        进入体验 / 实时换皮
                      </button>
                    </div>
                  </div>

                  <div className="app-card-body">
                    <h2 className="app-card-title" title={activity.title}>
                      {activity.title}
                    </h2>
                    <div className="app-card-meta-row">
                      <span>
                        {activity.prizeCount} 项奖品 · {visual.featureNote}
                      </span>
                      <span className="app-card-heat" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Flame size={13} strokeWidth={2.2} />
                        {visual.heatLabel}
                      </span>
                    </div>
                    <div className="app-card-id-row">
                      <span>{activity.activityId}</span>
                      <span>
                        截止 {formatIsoDateTime(activity.endsAt).slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}

            {filteredExtensions.map((card) => (
              <article className="app-activity-card" key={card.id}>
                <div className="saas-phone-statusbar">
                  <span>9:41</span>
                  <span className="saas-phone-statusbar-title">
                    {card.title.split(" · ")[0]}
                  </span>
                  <span>•••</span>
                </div>

                <div className="saas-card-cover">
                  <img
                    className="saas-card-cover-img"
                    src={card.coverUrl}
                    alt={card.title}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="saas-card-engine-pill">{card.engineTag}</span>
                  <div className="saas-card-hover-cta">
                    <button
                      type="button"
                      className="app-card-open-btn"
                      onClick={() =>
                        props.onSelectActivity(
                          parseActivityId(card.linkedActivityId),
                        )
                      }
                    >
                      0 元体验同款内核
                    </button>
                  </div>
                </div>

                <div className="app-card-body">
                  <h2 className="app-card-title" title={card.title}>
                    {card.title}
                  </h2>
                  <div className="app-card-meta-row">
                    <span>{card.meta}</span>
                    <span className="app-card-heat" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <Flame size={13} strokeWidth={2.2} />
                      {card.heatLabel}
                    </span>
                  </div>
                  <div className="app-card-id-row">
                    <span>场景扩展方案</span>
                    <span>支持一键换皮</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="saas-pagination-bar">
          <span>
            当前展示 <strong>{totalVisible}</strong> 款互动模板（含{" "}
            <strong>{props.activities.length}</strong>{" "}
            款真实可运行引擎活动），支持零代码在线换皮与真库闭环核销
          </span>
          {(selectedCategory !== "全部" ||
            selectedEngine !== "all" ||
            normalizedQuery.length > 0) && (
            <button
              type="button"
              className="app-btn app-btn-outline"
              onClick={resetFilters}
            >
              重置全部筛选
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
