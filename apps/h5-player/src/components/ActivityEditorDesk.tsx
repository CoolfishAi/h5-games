import { useEffect, useMemo, useRef, useState } from "react";
import {
  CircleCheck,
  CircleX,
  CopyPlus,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import {
  ActivitySnapshotSchema,
  type ActivityId,
  type ActivitySnapshot,
  type ActivityStatus,
  type ActivitySummary,
  type LeadField,
  type PrizeConfig,
  type PrizeInventoryItem,
} from "@h5-games/contract";
import { isGameApiError, type GameApiClient } from "@h5-games/shell";

export interface ActivityEditorDeskProps {
  readonly api: GameApiClient;
  readonly activities: readonly ActivitySummary[];
  readonly initialActivityId?: ActivityId;
  readonly onSaved: (activityId: ActivityId) => Promise<void> | void;
  readonly onPreviewActivity: (activityId: ActivityId) => void;
}

export type EditorMode = "edit" | "create";

export interface EditablePrizeDraft {
  readonly prizeId: string;
  readonly name: string;
  readonly kind: PrizeConfig["kind"];
  readonly imageUrl: string;
  readonly weight: number;
  readonly totalStock: number;
  readonly instructions: string;
  readonly expiresAt: string;
  readonly requiredFields: readonly LeadField[];
}

export interface ActivityEditorDraft {
  readonly activityId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly engineId: string;
  readonly status: ActivityStatus;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly maxPlaysPerDay: number;
  readonly gameDurationSec: string;
  readonly minScoreToDraw: string;
  readonly rulesText: readonly string[];
  readonly skin: Readonly<Record<string, string>>;
  readonly share: ActivitySnapshot["share"];
  readonly engineParams: Readonly<Record<string, unknown>>;
  readonly prizes: readonly EditablePrizeDraft[];
}

export interface PrizeProbabilityStats {
  readonly totalWeight: number;
  readonly winningWeight: number;
  readonly winRatePercent: number;
  readonly segments: readonly {
    readonly prizeId: string;
    readonly name: string;
    readonly kind: PrizeConfig["kind"];
    readonly weight: number;
    readonly percent: number;
    readonly color: string;
  }[];
}

export type DraftValidationResult =
  | { readonly ok: true; readonly snapshot: ActivitySnapshot }
  | { readonly ok: false; readonly message: string };

const CANONICAL_SKIN_SLOTS: readonly {
  readonly key: "themePrimary" | "accentColor" | "themeBgTop" | "themeBgBottom";
  readonly label: string;
  readonly fallback: string;
}[] = [
  { key: "themePrimary", label: "主品牌色", fallback: "#E11D48" },
  { key: "accentColor", label: "高亮强调色", fallback: "#FBBF24" },
  { key: "themeBgTop", label: "舞台背景上色", fallback: "#7F1D1D" },
  { key: "themeBgBottom", label: "舞台背景下色", fallback: "#240808" },
];

const LEAD_FIELD_OPTIONS: readonly { readonly field: LeadField; readonly label: string }[] = [
  { field: "name", label: "姓名 (name)" },
  { field: "phone", label: "手机号 (phone)" },
  { field: "address", label: "地址 (address)" },
  { field: "wechatId", label: "微信号 (wechatId)" },
];

const SEGMENT_COLORS = [
  "#2563EB",
  "#F59E0B",
  "#10B981",
  "#EC4899",
  "#8B5CF6",
  "#06B6D4",
  "#F97316",
] as const;

const DEFAULT_PRIZE_IMAGE = "/assets/nano-banana/prize-coffee.jpg";
const DEFAULT_MISS_IMAGE = "/assets/nano-banana/prize-lucky-charm.jpg";
const DEFAULT_START_ISO = "2026-01-01T00:00:00+08:00";
const DEFAULT_END_ISO = "2028-12-31T23:59:59+08:00";

function normalizeHexColor(value: string | undefined, fallback: string): string {
  if (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function calculatePrizeProbabilities(
  prizes: readonly Pick<EditablePrizeDraft, "prizeId" | "name" | "kind" | "weight">[],
): PrizeProbabilityStats {
  const safeWeights = prizes.map((item) =>
    Number.isFinite(item.weight) && item.weight > 0 ? item.weight : 0,
  );
  const totalWeight = safeWeights.reduce((sum, w) => sum + w, 0);
  const winningWeight = prizes.reduce((sum, item, idx) => {
    const w = safeWeights[idx] ?? 0;
    return item.kind === "none" ? sum : sum + w;
  }, 0);

  let colorIdx = 0;
  const segments = prizes.map((item, idx) => {
    const weight = safeWeights[idx] ?? 0;
    const percent = totalWeight > 0 ? (weight * 100) / totalWeight : 0;
    const color =
      item.kind === "none"
        ? "#CBD5E1"
        : (SEGMENT_COLORS[colorIdx++ % SEGMENT_COLORS.length] ?? "#2563EB");
    return {
      prizeId: item.prizeId,
      name: item.name || `奖品 ${idx + 1}`,
      kind: item.kind,
      weight,
      percent,
      color,
    };
  });

  return {
    totalWeight,
    winningWeight,
    winRatePercent: totalWeight > 0 ? (winningWeight * 100) / totalWeight : 0,
    segments,
  };
}

export function snapshotToEditorDraft(
  snapshot: ActivitySnapshot,
): ActivityEditorDraft {
  return {
    activityId: snapshot.activityId,
    title: snapshot.title,
    subtitle: snapshot.subtitle ?? "",
    engineId: snapshot.engineId,
    status: snapshot.status,
    startsAt: snapshot.startsAt,
    endsAt: snapshot.endsAt,
    maxPlaysPerDay: snapshot.rules.maxPlaysPerDay,
    gameDurationSec:
      snapshot.rules.gameDurationSec !== undefined
        ? String(snapshot.rules.gameDurationSec)
        : "",
    minScoreToDraw:
      snapshot.rules.minScoreToDraw !== undefined
        ? String(snapshot.rules.minScoreToDraw)
        : "",
    rulesText: snapshot.rules.rulesText,
    skin: { ...snapshot.skin },
    share: { ...snapshot.share },
    engineParams: { ...snapshot.engineParams },
    prizes: snapshot.prizes.map((prize) => ({
      prizeId: prize.prizeId,
      name: prize.name,
      kind: prize.kind,
      imageUrl: prize.imageUrl,
      weight: prize.weight,
      totalStock: prize.kind === "none" ? 0 : prize.totalStock,
      instructions:
        prize.kind === "redeem_code" ? prize.instructions : "凭兑换码到店核销领取",
      expiresAt:
        prize.kind === "redeem_code" ? prize.expiresAt : snapshot.endsAt,
      requiredFields:
        prize.kind === "lead_capture" ? [...prize.requiredFields] : ["name", "phone"],
    })),
  };
}

export function createDraftFromSummary(
  summary: ActivitySummary | undefined,
): ActivityEditorDraft {
  const activityId = summary?.activityId ?? "act-custom-promo";
  const endsAt = summary?.endsAt ?? DEFAULT_END_ISO;
  return {
    activityId,
    title: summary?.title ?? "春季营销抽奖活动",
    subtitle: summary?.subtitle ?? "参与互动即可赢取品牌好礼",
    engineId: summary?.engineId ?? "wheel-lottery",
    status: summary?.status ?? "active",
    startsAt: summary?.startsAt ?? DEFAULT_START_ISO,
    endsAt,
    maxPlaysPerDay: 5,
    gameDurationSec: "",
    minScoreToDraw: "",
    rulesText: ["每人每日最多参与 5 次", "中奖后请按指引完成核销或留资"],
    skin: {
      themePrimary: "#E11D48",
      accentColor: "#FBBF24",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#240808",
    },
    share: {
      title: summary?.title ?? "春季营销抽奖活动",
      description: summary?.subtitle ?? "参与互动即可赢取品牌好礼",
      imageUrl: summary?.coverImageUrl ?? "/assets/saas/cover-spring-wheel.jpg",
    },
    engineParams: {},
    prizes: [
      {
        prizeId: `${activityId}-p1`,
        name: "一等奖 品牌礼盒",
        kind: "lead_capture",
        imageUrl: DEFAULT_PRIZE_IMAGE,
        weight: 10,
        totalStock: 20,
        instructions: "中奖后填写收货信息寄送",
        expiresAt: endsAt,
        requiredFields: ["name", "phone"],
      },
      {
        prizeId: `${activityId}-p2`,
        name: "二等奖 门店咖啡券",
        kind: "redeem_code",
        imageUrl: DEFAULT_PRIZE_IMAGE,
        weight: 35,
        totalStock: 200,
        instructions: "凭兑换码到店出示核销",
        expiresAt: endsAt,
        requiredFields: ["name", "phone"],
      },
      {
        prizeId: `${activityId}-miss`,
        name: "谢谢参与",
        kind: "none",
        imageUrl: DEFAULT_MISS_IMAGE,
        weight: 55,
        totalStock: 0,
        instructions: "",
        expiresAt: endsAt,
        requiredFields: ["name", "phone"],
      },
    ],
  };
}

export function createCloneDraft(
  base: ActivityEditorDraft,
  suffix = String(Date.now()).slice(-4),
): ActivityEditorDraft {
  const newActivityId = `${base.activityId.slice(0, 96)}-c${suffix}`;
  return {
    ...base,
    activityId: newActivityId,
    title: `${base.title.slice(0, 72)} (副本)`,
    prizes: base.prizes.map((prize, idx) => ({
      ...prize,
      prizeId: `${newActivityId}-p${idx + 1}`,
    })),
  };
}

export function addPrizeToDraft(draft: ActivityEditorDraft): ActivityEditorDraft {
  const nextIndex = draft.prizes.length + 1;
  const newPrize: EditablePrizeDraft = {
    prizeId: `${draft.activityId}-p${nextIndex}`,
    name: `新增奖品 ${nextIndex}`,
    kind: "redeem_code",
    imageUrl: DEFAULT_PRIZE_IMAGE,
    weight: 10,
    totalStock: 50,
    instructions: "凭兑换码到店核销领取",
    expiresAt: draft.endsAt || DEFAULT_END_ISO,
    requiredFields: ["name", "phone"],
  };
  return {
    ...draft,
    prizes: [...draft.prizes, newPrize],
  };
}

export function removePrizeFromDraft(
  draft: ActivityEditorDraft,
  index: number,
): ActivityEditorDraft {
  if (draft.prizes.length <= 1) {
    return draft;
  }
  return {
    ...draft,
    prizes: draft.prizes.filter((_, i) => i !== index),
  };
}

export function validateAndBuildActivitySnapshot(
  draft: ActivityEditorDraft,
): DraftValidationResult {
  if (draft.prizes.length === 0) {
    return { ok: false, message: "奖品池不能为空，请至少保留 1 项奖品" };
  }

  const startMs = Date.parse(draft.startsAt);
  const endMs = Date.parse(draft.endsAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return {
      ok: false,
      message: "活动开始/结束时间需为带时区偏移的 ISO 时间（如 2026-01-01T00:00:00+08:00）",
    };
  }
  if (endMs <= startMs) {
    return { ok: false, message: "活动结束时间必须晚于开始时间" };
  }

  const seenPrizeIds = new Set<string>();
  let totalWeight = 0;
  const builtPrizes: unknown[] = [];

  for (let i = 0; i < draft.prizes.length; i += 1) {
    const item = draft.prizes[i]!;
    const trimmedId = item.prizeId.trim();
    if (trimmedId.length === 0) {
      return { ok: false, message: `第 ${i + 1} 项奖品缺少 prizeId` };
    }
    if (seenPrizeIds.has(trimmedId)) {
      return { ok: false, message: `奖品 ID 重复：${trimmedId}` };
    }
    seenPrizeIds.add(trimmedId);

    const weight = Number(item.weight);
    if (!Number.isFinite(weight) || weight < 0) {
      return { ok: false, message: `奖品 ${item.name || trimmedId} 权重必须为非负数` };
    }
    totalWeight += weight;

    if (item.kind === "none") {
      builtPrizes.push({
        prizeId: trimmedId,
        name: item.name.trim(),
        kind: "none",
        imageUrl: item.imageUrl.trim() || DEFAULT_MISS_IMAGE,
        weight,
      });
    } else if (item.kind === "redeem_code") {
      if (item.instructions.trim().length === 0) {
        return {
          ok: false,
          message: `兑换码奖品「${item.name || trimmedId}」必须填写核销指引`,
        };
      }
      builtPrizes.push({
        prizeId: trimmedId,
        name: item.name.trim(),
        kind: "redeem_code",
        imageUrl: item.imageUrl.trim() || DEFAULT_PRIZE_IMAGE,
        weight,
        totalStock: Math.max(0, Math.floor(Number(item.totalStock) || 0)),
        instructions: item.instructions.trim(),
        expiresAt: item.expiresAt.trim() || draft.endsAt.trim(),
      });
    } else {
      if (item.requiredFields.length === 0) {
        return {
          ok: false,
          message: `留资奖品「${item.name || trimmedId}」至少勾选 1 个必填字段`,
        };
      }
      builtPrizes.push({
        prizeId: trimmedId,
        name: item.name.trim(),
        kind: "lead_capture",
        imageUrl: item.imageUrl.trim() || DEFAULT_PRIZE_IMAGE,
        weight,
        totalStock: Math.max(0, Math.floor(Number(item.totalStock) || 0)),
        requiredFields: item.requiredFields,
      });
    }
  }

  if (totalWeight <= 0) {
    return { ok: false, message: "奖品池总权重必须大于 0" };
  }

  const parsedDuration =
    draft.gameDurationSec.trim().length > 0
      ? Number(draft.gameDurationSec)
      : undefined;
  const parsedMinScore =
    draft.minScoreToDraw.trim().length > 0
      ? Number(draft.minScoreToDraw)
      : undefined;

  const rawSnapshot = {
    activityId: draft.activityId.trim(),
    title: draft.title.trim(),
    ...(draft.subtitle.trim().length > 0
      ? { subtitle: draft.subtitle.trim() }
      : {}),
    engineId: draft.engineId.trim(),
    status: draft.status,
    startsAt: draft.startsAt.trim(),
    endsAt: draft.endsAt.trim(),
    skin: draft.skin,
    rules: {
      maxPlaysPerDay: Math.max(1, Math.floor(Number(draft.maxPlaysPerDay) || 1)),
      ...(parsedDuration !== undefined && Number.isFinite(parsedDuration)
        ? { gameDurationSec: Math.floor(parsedDuration) }
        : {}),
      ...(parsedMinScore !== undefined && Number.isFinite(parsedMinScore)
        ? { minScoreToDraw: Math.floor(parsedMinScore) }
        : {}),
      rulesText:
        draft.rulesText.length > 0 ? draft.rulesText : ["参与互动赢取好礼"],
    },
    share: {
      ...draft.share,
      title: draft.title.trim() || draft.share.title,
      description: draft.subtitle.trim() || draft.share.description,
    },
    prizes: builtPrizes,
    engineParams: draft.engineParams,
  };

  const parsed = ActivitySnapshotSchema.safeParse(rawSnapshot);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      message: firstIssue
        ? `配置校验失败 (${firstIssue.path.join(".") || "activity"}): ${firstIssue.message}`
        : "活动配置格式无效",
    };
  }
  return { ok: true, snapshot: parsed.data };
}

export function buildFallbackInventoryMap(
  prizes: readonly PrizeConfig[],
): Readonly<Record<string, number | null>> {
  const map: Record<string, number | null> = {};
  for (const prize of prizes) {
    map[prize.prizeId] = prize.kind === "none" ? null : prize.totalStock;
  }
  return map;
}

export function inventoryItemsToMap(
  items: readonly PrizeInventoryItem[],
): Readonly<Record<string, number | null>> {
  const map: Record<string, number | null> = {};
  for (const item of items) {
    map[item.prizeId] = item.remainingStock;
  }
  return map;
}

export async function submitActivityEditorDraft(params: {
  readonly api: GameApiClient;
  readonly mode: EditorMode;
  readonly draft: ActivityEditorDraft;
  readonly adminKey: string;
  readonly loadedSnapshot: ActivitySnapshot | null;
  readonly selectedActivityId?: string;
}): Promise<
  | {
      readonly ok: true;
      readonly activity: ActivitySnapshot;
      readonly created: boolean;
      readonly inventoryMap: Readonly<Record<string, number | null>>;
    }
  | { readonly ok: false; readonly message: string }
> {
  if (params.mode === "edit") {
    const draftId = params.draft.activityId.trim();
    if (
      params.loadedSnapshot === null ||
      params.loadedSnapshot.activityId !== draftId
    ) {
      return {
        ok: false,
        message:
          "请先点击「载入活动」拉取当前服务端配置后再保存，以免覆盖真实奖品与皮肤参数",
      };
    }
    if (
      params.selectedActivityId !== undefined &&
      params.selectedActivityId !== draftId
    ) {
      return {
        ok: false,
        message:
          "已切换目标活动，请先点击「载入活动」拉取新选活动的服务端配置后再保存",
      };
    }
  }

  const trimmedKey = params.adminKey.trim();
  if (trimmedKey.length === 0) {
    return {
      ok: false,
      message: "请填写管理员密钥（ADMIN_API_KEY）后再保存到服务端",
    };
  }

  const built = validateAndBuildActivitySnapshot(params.draft);
  if (!built.ok) {
    return built;
  }

  try {
    const response =
      params.mode === "create"
        ? await params.api.createAdminActivity(
            { activity: built.snapshot },
            { adminKey: trimmedKey },
          )
        : await params.api.updateAdminActivity(
            built.snapshot.activityId,
            { activity: built.snapshot },
            { adminKey: trimmedKey },
          );

    let inventoryMap = buildFallbackInventoryMap(response.activity.prizes);
    try {
      const refreshed = await params.api.getAdminActivity(
        response.activity.activityId,
        { adminKey: trimmedKey },
      );
      if (refreshed && Array.isArray(refreshed.prizeInventory)) {
        inventoryMap = inventoryItemsToMap(refreshed.prizeInventory);
      }
    } catch {
      // Best-effort refresh; keep rebuilt inventory map from saved prizes
    }

    return {
      ok: true,
      activity: response.activity,
      created: response.created,
      inventoryMap,
    };
  } catch (err) {
    return {
      ok: false,
      message: isGameApiError(err)
        ? `[${err.code}] ${err.apiError.message}`
        : err instanceof Error
          ? err.message
          : "保存失败，请检查后端 API 与管理员密钥",
    };
  }
}

export function ActivityEditorDesk(props: ActivityEditorDeskProps) {
  const initialSummary = useMemo(
    () =>
      props.activities.find((a) => a.activityId === props.initialActivityId) ??
      props.activities[0],
    [props.activities, props.initialActivityId],
  );

  const [selectedActivityId, setSelectedActivityId] = useState<string>(
    initialSummary?.activityId ?? props.initialActivityId ?? "act-spring-wheel",
  );
  const [adminKey, setAdminKey] = useState("");
  const [mode, setMode] = useState<EditorMode>("edit");
  const [draft, setDraft] = useState<ActivityEditorDraft>(() =>
    createDraftFromSummary(initialSummary),
  );
  const syncedSummaryRef = useRef<boolean>(initialSummary !== undefined);
  useEffect(() => {
    if (!syncedSummaryRef.current && initialSummary !== undefined) {
      syncedSummaryRef.current = true;
      setSelectedActivityId(initialSummary.activityId);
      setDraft(createDraftFromSummary(initialSummary));
    }
  }, [initialSummary]);
  const [loadedSnapshot, setLoadedSnapshot] = useState<ActivitySnapshot | null>(
    null,
  );
  const [loadedInventoryMap, setLoadedInventoryMap] = useState<
    Readonly<Record<string, number | null>>
  >({});
  const [inventoryMap, setInventoryMap] = useState<
    Readonly<Record<string, number | null>>
  >({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    readonly kind: "success" | "error";
    readonly message: string;
  } | null>(null);

  const probStats = useMemo(
    () => calculatePrizeProbabilities(draft.prizes),
    [draft.prizes],
  );

  const updatePrize = (
    index: number,
    updater: (prev: EditablePrizeDraft) => EditablePrizeDraft,
  ): void => {
    setDraft((prev) => ({
      ...prev,
      prizes: prev.prizes.map((item, i) => (i === index ? updater(item) : item)),
    }));
  };

  const handleLoadActivity = async (targetId = selectedActivityId): Promise<void> => {
    const trimmedKey = adminKey.trim();
    if (trimmedKey.length === 0) {
      setBanner({
        kind: "error",
        message: "请先输入管理员密钥（ADMIN_API_KEY），再从服务端载入完整活动配置",
      });
      return;
    }
    setLoading(true);
    setBanner(null);
    try {
      const response = await props.api.getAdminActivity(
        targetId as ActivityId,
        { adminKey: trimmedKey },
      );
      const nextInv = inventoryItemsToMap(response.prizeInventory);
      setLoadedSnapshot(response.activity);
      setLoadedInventoryMap(nextInv);
      setDraft(snapshotToEditorDraft(response.activity));
      setInventoryMap(nextInv);
      setMode("edit");
      setBanner({
        kind: "success",
        message: `已从服务端载入活动「${response.activity.title}」（${response.activity.prizes.length} 项奖品）`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        message: isGameApiError(err)
          ? `[${err.code}] ${err.apiError.message}`
          : err instanceof Error
            ? err.message
            : "载入活动配置失败",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCreateClone = (): void => {
    setBanner(null);
    if (mode === "edit") {
      setDraft((prev) => createCloneDraft(prev));
      setInventoryMap({});
      setMode("create");
    } else {
      setMode("edit");
      if (loadedSnapshot !== null) {
        setDraft(snapshotToEditorDraft(loadedSnapshot));
        setSelectedActivityId(loadedSnapshot.activityId);
        setInventoryMap(loadedInventoryMap);
      } else {
        const matched = props.activities.find(
          (a) => a.activityId === selectedActivityId,
        );
        if (matched) {
          setDraft(createDraftFromSummary(matched));
        }
      }
    }
  };

  const handleSave = async (): Promise<void> => {
    if (saving) {
      return;
    }
    setSaving(true);
    setBanner(null);
    const result = await submitActivityEditorDraft({
      api: props.api,
      mode,
      draft,
      adminKey,
      loadedSnapshot,
      selectedActivityId,
    });
    setSaving(false);

    if (!result.ok) {
      setBanner({ kind: "error", message: result.message });
      return;
    }

    setLoadedSnapshot(result.activity);
    setLoadedInventoryMap(result.inventoryMap);
    setInventoryMap(result.inventoryMap);
    setDraft(snapshotToEditorDraft(result.activity));
    setSelectedActivityId(result.activity.activityId);
    setMode("edit");
    setBanner({
      kind: "success",
      message: result.created
        ? `新活动「${result.activity.title}」已创建并上线服务端 ✓`
        : `活动「${result.activity.title}」配置与库存已原子同步至服务端 ✓`,
    });
    await props.onSaved(result.activity.activityId);
  };

  const handleExportJson = (): void => {
    const built = validateAndBuildActivitySnapshot(draft);
    if (!built.ok) {
      setBanner({ kind: "error", message: built.message });
      return;
    }
    if (typeof document === "undefined" || typeof URL === "undefined") {
      return;
    }
    const blob = new Blob([`${JSON.stringify(built.snapshot, null, 2)}\n`], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${built.snapshot.activityId}.json`;
    anchor.click();
    if (typeof window !== "undefined") {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      URL.revokeObjectURL(url);
    }
    setBanner({
      kind: "success",
      message: `已导出模板 JSON：${built.snapshot.activityId}.json`,
    });
  };

  const handlePreview = (): void => {
    const built = validateAndBuildActivitySnapshot(draft);
    const targetId = built.ok
      ? built.snapshot.activityId
      : (selectedActivityId as ActivityId);
    props.onPreviewActivity(targetId);
  };

  const colorStripPrimary = normalizeHexColor(draft.skin["themePrimary"], "#E11D48");
  const colorStripAccent = normalizeHexColor(draft.skin["accentColor"], "#FBBF24");
  const colorStripTop = normalizeHexColor(draft.skin["themeBgTop"], "#7F1D1D");
  const colorStripBottom = normalizeHexColor(draft.skin["themeBgBottom"], "#240808");

  return (
    <section className="app-desk-shell" data-testid="activity-editor-desk">
      <div className="saas-desk-header">
        <div>
          <span className="app-desk-kicker">
            COMMERCIAL SAAS · 可视化活动与概率权重配置台
          </span>
          <h1 className="app-desk-title">活动配置 / 奖品池与概率编辑器</h1>
        </div>
        <div className="saas-endpoint-pill">
          <span className="saas-telemetry-dot" aria-hidden="true" />
          <span>POST / PUT /api/admin/activities</span>
        </div>
      </div>

      {/* Top Toolbar: Admin Key + Load Activity + Create Clone Toggle */}
      <div className="app-desk-card saas-ops-toolbar-card">
        <div className="saas-ops-toolbar-grid">
          <div className="app-field">
            <div className="app-field-label-row">
              <label className="app-field-label" htmlFor="editor-admin-key">
                管理员密钥 (ADMIN_API_KEY)
              </label>
              <span className="app-field-hint">仅随请求头发送，绝不落盘</span>
            </div>
            <input
              id="editor-admin-key"
              data-testid="editor-admin-key"
              type="password"
              autoComplete="off"
              className="app-field-input app-field-input-mono"
              placeholder="输入服务端 ADMIN_API_KEY（演示模式：demo-admin）"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
            />
          </div>

          <div className="app-field">
            <div className="app-field-label-row">
              <label className="app-field-label" htmlFor="editor-activity-select">
                选择线上活动
              </label>
              <span className="app-field-hint">
                共 {props.activities.length} 个活动可载入
              </span>
            </div>
            <select
              id="editor-activity-select"
              data-testid="editor-activity-select"
              className="app-field-input"
              value={selectedActivityId}
              onChange={(e) => setSelectedActivityId(e.target.value)}
            >
              {props.activities.length === 0 ? (
                <option value={selectedActivityId}>{selectedActivityId}</option>
              ) : (
                props.activities.map((item) => (
                  <option key={item.activityId} value={item.activityId}>
                    {item.title} ({item.activityId})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="saas-ops-toolbar-btns">
            <button
              type="button"
              data-testid="editor-load-btn"
              className="app-btn app-btn-primary saas-btn-icon"
              disabled={loading}
              onClick={() => void handleLoadActivity()}
            >
              <RefreshCw size={15} strokeWidth={2.2} />
              <span>{loading ? "载入中..." : "载入活动"}</span>
            </button>
            <button
              type="button"
              data-testid="editor-mode-create-btn"
              className={`app-btn saas-btn-icon ${
                mode === "create" ? "app-btn-secondary" : "app-btn-outline"
              }`}
              onClick={handleToggleCreateClone}
            >
              <CopyPlus size={15} strokeWidth={2.2} />
              <span>
                {mode === "create" ? "返回编辑模式" : "新建活动 (基于当前克隆)"}
              </span>
            </button>
          </div>
        </div>

        {banner ? (
          <div
            data-testid="editor-status-banner"
            data-status={banner.kind}
            role={banner.kind === "error" ? "alert" : "status"}
            className={`app-verify-banner ${
              banner.kind === "success" ? "app-verify-ok" : "app-verify-fail"
            }`}
          >
            <div className="app-verify-banner-head">
              <span
                className={`app-verify-tag ${
                  banner.kind === "success"
                    ? "app-verify-tag-ok"
                    : "app-verify-tag-fail"
                } saas-inline-flex`}
              >
                {banner.kind === "success" ? (
                  <CircleCheck size={14} strokeWidth={2.2} />
                ) : (
                  <CircleX size={14} strokeWidth={2.2} />
                )}
                <span>{banner.kind === "success" ? "操作成功" : "校验 / 请求失败"}</span>
              </span>
              <span className="app-field-hint">
                当前模式：{mode === "create" ? "新建克隆活动 (POST)" : "编辑已有活动 (PUT)"}
              </span>
            </div>
            <p className="app-desk-desc">{banner.message}</p>
          </div>
        ) : null}
      </div>

      {/* Main 2-Column Configuration: Base Metadata & Rules/Skin */}
      <div className="saas-desk-two-col">
        {/* Left: 基础配置 */}
        <div className="app-desk-card">
          <div className="app-verify-history-head">
            <h2 className="saas-card-heading">基础配置</h2>
            <span
              className={`app-verify-tag ${
                mode === "create" ||
                (loadedSnapshot !== null &&
                  loadedSnapshot.activityId === draft.activityId)
                  ? "app-verify-tag-ok"
                  : "app-verify-tag-fail"
              }`}
            >
              {mode === "create"
                ? "新建模式 · ID 可编辑"
                : loadedSnapshot !== null &&
                    loadedSnapshot.activityId === draft.activityId
                  ? "已载入服务端配置 · ID 只读"
                  : "未载入服务端配置 · 请先点击「载入活动」"}
            </span>
          </div>

          <div className="saas-editor-form-grid">
            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-activity-id">
                活动 ID (activityId)
              </label>
              <input
                id="ed-activity-id"
                data-testid="editor-activity-id"
                type="text"
                className="app-field-input app-field-input-mono"
                readOnly={mode === "edit"}
                value={draft.activityId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, activityId: e.target.value }))
                }
              />
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-engine-id">
                绑定引擎 (engineId)
              </label>
              <input
                id="ed-engine-id"
                data-testid="editor-engine-id"
                type="text"
                className="app-field-input app-field-input-mono"
                value={draft.engineId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, engineId: e.target.value }))
                }
              />
            </div>

            <div className="app-field saas-col-span-2">
              <label className="app-field-label" htmlFor="ed-title">
                活动主标题
              </label>
              <input
                id="ed-title"
                data-testid="editor-title"
                type="text"
                className="app-field-input"
                value={draft.title}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, title: e.target.value }))
                }
              />
            </div>

            <div className="app-field saas-col-span-2">
              <label className="app-field-label" htmlFor="ed-subtitle">
                副标题 / 营销标语
              </label>
              <input
                id="ed-subtitle"
                data-testid="editor-subtitle"
                type="text"
                className="app-field-input"
                value={draft.subtitle}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                }
              />
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-status">
                活动状态
              </label>
              <select
                id="ed-status"
                data-testid="editor-status"
                className="app-field-input"
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    status: e.target.value as ActivityStatus,
                  }))
                }
              >
                <option value="active">active · 上线中</option>
                <option value="draft">draft · 草稿</option>
                <option value="paused">paused · 已暂停</option>
                <option value="ended">ended · 已结束</option>
              </select>
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-max-plays">
                每人每日上限 (maxPlaysPerDay)
              </label>
              <input
                id="ed-max-plays"
                data-testid="editor-max-plays"
                type="number"
                min={1}
                className="app-field-input"
                value={draft.maxPlaysPerDay}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    maxPlaysPerDay: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
              />
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-starts-at">
                开始时间 (ISO +08:00)
              </label>
              <input
                id="ed-starts-at"
                data-testid="editor-starts-at"
                type="text"
                className="app-field-input app-field-input-mono"
                value={draft.startsAt}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, startsAt: e.target.value }))
                }
              />
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-ends-at">
                结束时间 (ISO +08:00)
              </label>
              <input
                id="ed-ends-at"
                data-testid="editor-ends-at"
                type="text"
                className="app-field-input app-field-input-mono"
                value={draft.endsAt}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, endsAt: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        {/* Right: 规则与皮肤配置 */}
        <div className="app-desk-card">
          <div className="app-verify-history-head">
            <h2 className="saas-card-heading">规则与标准皮肤配色</h2>
            <span className="app-field-hint">Canonical 4 Tokens</span>
          </div>

          <div className="saas-editor-form-grid">
            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-duration">
                游戏时长秒数 (gameDurationSec)
              </label>
              <input
                id="ed-duration"
                type="number"
                min={1}
                placeholder="抽奖模式可留空"
                className="app-field-input"
                value={draft.gameDurationSec}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    gameDurationSec: e.target.value,
                  }))
                }
              />
            </div>

            <div className="app-field">
              <label className="app-field-label" htmlFor="ed-min-score">
                抽奖达标分 (minScoreToDraw)
              </label>
              <input
                id="ed-min-score"
                type="number"
                min={0}
                placeholder="抽奖模式可留空"
                className="app-field-input"
                value={draft.minScoreToDraw}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    minScoreToDraw: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          {/* Live Mini Color Strip Preview */}
          <div
            className="saas-skin-strip-preview"
            style={{
              background: `linear-gradient(135deg, ${colorStripTop} 0%, ${colorStripBottom} 100%)`,
            }}
          >
            <div className="saas-skin-strip-copy">
              <span
                className="saas-skin-strip-badge"
                style={{ background: colorStripAccent, color: "#111827" }}
              >
                配色实时预览
              </span>
              <strong className="saas-skin-strip-title">{draft.title || "活动预览"}</strong>
            </div>
            <span
              className="saas-skin-strip-cta"
              style={{ background: colorStripPrimary, color: "#FFFFFF" }}
            >
              立即参与
            </span>
          </div>

          <div className="saas-editor-color-grid">
            {CANONICAL_SKIN_SLOTS.map((slot) => {
              const current = normalizeHexColor(
                draft.skin[slot.key],
                slot.fallback,
              );
              return (
                <div className="app-slot-field" key={slot.key}>
                  <div className="app-slot-head">
                    <span className="app-slot-name">{slot.label}</span>
                    <span className="app-slot-key">{slot.key}</span>
                  </div>
                  <div className="app-color-row">
                    <input
                      type="color"
                      aria-label={slot.label}
                      className="app-color-picker"
                      value={current}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          skin: { ...prev.skin, [slot.key]: e.target.value },
                        }))
                      }
                    />
                    <input
                      type="text"
                      className="app-text-input"
                      value={draft.skin[slot.key] ?? slot.fallback}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          skin: { ...prev.skin, [slot.key]: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prize Pool & Probability Weight Editor */}
      <div className="app-desk-card">
        <div className="saas-editor-prize-head">
          <div>
            <h2 className="saas-card-heading">可视化奖品池 &amp; 概率权重编辑器</h2>
            <p className="app-desk-desc">
              权重实时换算为服务端开奖概率；更新库存时服务端将自动保留已发出数量避免超发。
            </p>
          </div>
          <button
            type="button"
            data-testid="editor-add-prize-btn"
            className="app-btn app-btn-secondary saas-btn-icon"
            onClick={() => setDraft((prev) => addPrizeToDraft(prev))}
          >
            <Plus size={15} strokeWidth={2.4} />
            <span>+ 添加奖品</span>
          </button>
        </div>

        {/* Live Probability Summary & Stacked Distribution Bar */}
        <div className="saas-prob-summary" data-testid="editor-prob-summary">
          <div className="saas-prob-metrics">
            <div className="saas-prob-stat">
              <span className="saas-prob-stat-k">奖品项数</span>
              <strong className="saas-prob-stat-v">{draft.prizes.length} 项</strong>
            </div>
            <div className="saas-prob-stat">
              <span className="saas-prob-stat-k">总权重</span>
              <strong className="saas-prob-stat-v" data-testid="editor-total-weight">
                {probStats.totalWeight}
              </strong>
            </div>
            <div className="saas-prob-stat">
              <span className="saas-prob-stat-k">综合中奖概率</span>
              <strong
                className="saas-prob-stat-v saas-prob-stat-highlight"
                data-testid="editor-win-rate"
              >
                {probStats.winRatePercent.toFixed(1)}%
              </strong>
            </div>
          </div>

          <div
            className="saas-prob-bar"
            data-testid="editor-prob-bar"
            role="img"
            aria-label={`综合中奖率 ${probStats.winRatePercent.toFixed(1)}%`}
          >
            {probStats.segments.map((seg, idx) =>
              seg.percent > 0 ? (
                <div
                  key={`${seg.prizeId}-${idx}`}
                  className="saas-prob-segment"
                  style={{
                    width: `${seg.percent}%`,
                    backgroundColor: seg.color,
                  }}
                  title={`${seg.name}: ${seg.percent.toFixed(1)}%`}
                />
              ) : null,
            )}
          </div>

          <div className="saas-prob-legend">
            {probStats.segments.map((seg, idx) => (
              <span className="saas-prob-legend-item" key={`${seg.prizeId}-leg-${idx}`}>
                <span
                  className="saas-prob-legend-dot"
                  style={{ backgroundColor: seg.color }}
                />
                <span>
                  {seg.name} ({seg.percent.toFixed(1)}%)
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Editable Prize Rows */}
        <div className="saas-prize-rows">
          {draft.prizes.map((prize, index) => {
            const seg = probStats.segments[index];
            const remaining = inventoryMap[prize.prizeId];
            return (
              <div
                className="saas-prize-row-card"
                key={`prize-row-${index}`}
                data-testid="editor-prize-row"
              >
                <div className="saas-prize-row-top">
                  <div className="saas-prize-row-title">
                    <span
                      className="saas-prob-legend-dot"
                      style={{ backgroundColor: seg?.color ?? "#2563EB" }}
                    />
                    <strong>奖品 #{index + 1}</strong>
                    <span className="saas-prob-pill">
                      概率 {(seg?.percent ?? 0).toFixed(1)}%
                    </span>
                    {remaining !== undefined && remaining !== null ? (
                      <span className="saas-stock-pill">
                        当前余量 {remaining}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="app-btn app-btn-outline saas-btn-sm saas-btn-icon"
                    disabled={draft.prizes.length <= 1}
                    data-testid={`editor-delete-prize-${index}`}
                    onClick={() =>
                      setDraft((prev) => removePrizeFromDraft(prev, index))
                    }
                  >
                    <Trash2 size={14} strokeWidth={2.2} />
                    <span>删除</span>
                  </button>
                </div>

                <div className="saas-prize-fields-grid">
                  <div className="app-field">
                    <label className="app-field-label">奖品 ID (prizeId)</label>
                    <input
                      type="text"
                      className="app-field-input app-field-input-mono"
                      value={prize.prizeId}
                      onChange={(e) =>
                        updatePrize(index, (p) => ({
                          ...p,
                          prizeId: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="app-field">
                    <label className="app-field-label">奖品名称</label>
                    <input
                      type="text"
                      className="app-field-input"
                      value={prize.name}
                      onChange={(e) =>
                        updatePrize(index, (p) => ({ ...p, name: e.target.value }))
                      }
                    />
                  </div>

                  <div className="app-field">
                    <label className="app-field-label">发奖类型 (kind)</label>
                    <select
                      className="app-field-input"
                      value={prize.kind}
                      onChange={(e) => {
                        const nextKind = e.target.value as PrizeConfig["kind"];
                        updatePrize(index, (p) => ({
                          ...p,
                          kind: nextKind,
                          totalStock:
                            nextKind !== "none" && p.totalStock <= 0
                              ? 100
                              : p.totalStock,
                          instructions:
                            nextKind === "redeem_code" &&
                            p.instructions.trim().length === 0
                              ? "凭兑换码到店核销领取"
                              : p.instructions,
                          expiresAt:
                            nextKind === "redeem_code" &&
                            p.expiresAt.trim().length === 0
                              ? draft.endsAt || DEFAULT_END_ISO
                              : p.expiresAt,
                          requiredFields:
                            nextKind === "lead_capture" &&
                            p.requiredFields.length === 0
                              ? ["name", "phone"]
                              : p.requiredFields,
                        }));
                      }}
                    >
                      <option value="redeem_code">redeem_code · 兑换码核销</option>
                      <option value="lead_capture">lead_capture · 留资寄送</option>
                      <option value="none">none · 未中奖 / 谢谢参与</option>
                    </select>
                  </div>

                  <div className="app-field">
                    <label className="app-field-label">概率权重 (weight)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="app-field-input"
                      value={prize.weight}
                      onChange={(e) =>
                        updatePrize(index, (p) => ({
                          ...p,
                          weight: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                  </div>

                  {prize.kind !== "none" ? (
                    <div className="app-field">
                      <label className="app-field-label">总库存 (totalStock)</label>
                      <input
                        type="number"
                        min={0}
                        className="app-field-input"
                        value={prize.totalStock}
                        onChange={(e) =>
                          updatePrize(index, (p) => ({
                            ...p,
                            totalStock: Math.max(
                              0,
                              Math.floor(Number(e.target.value) || 0),
                            ),
                          }))
                        }
                      />
                    </div>
                  ) : null}

                  {prize.kind === "redeem_code" ? (
                    <div className="app-field saas-col-span-2">
                      <label className="app-field-label">
                        核销指引 (instructions)
                      </label>
                      <input
                        type="text"
                        className="app-field-input"
                        value={prize.instructions}
                        onChange={(e) =>
                          updatePrize(index, (p) => ({
                            ...p,
                            instructions: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ) : null}

                  {prize.kind === "lead_capture" ? (
                    <div className="app-field saas-col-span-2">
                      <span className="app-field-label">
                        留资必填字段 (requiredFields)
                      </span>
                      <div className="saas-checkbox-row">
                        {LEAD_FIELD_OPTIONS.map((opt) => {
                          const checked = prize.requiredFields.includes(opt.field);
                          return (
                            <label
                              key={opt.field}
                              className={`saas-checkbox-chip${
                                checked ? " saas-checkbox-chip-on" : ""
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  updatePrize(index, (p) => {
                                    const nextFields = p.requiredFields.includes(
                                      opt.field,
                                    )
                                      ? p.requiredFields.filter(
                                          (f) => f !== opt.field,
                                        )
                                      : [...p.requiredFields, opt.field];
                                    return {
                                      ...p,
                                      requiredFields: nextFields,
                                    };
                                  })
                                }
                              />
                              <span>{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Primary Action Bar */}
        <div className="saas-editor-action-bar">
          <button
            type="button"
            data-testid="editor-save-btn"
            className="app-btn app-btn-primary saas-btn-icon"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <Save size={16} strokeWidth={2.2} />
            <span>{saving ? "保存同步中..." : "保存发布到服务端"}</span>
          </button>
          <button
            type="button"
            data-testid="editor-export-btn"
            className="app-btn app-btn-secondary saas-btn-icon"
            onClick={handleExportJson}
          >
            <Download size={16} strokeWidth={2.2} />
            <span>导出模板 JSON</span>
          </button>
          <button
            type="button"
            data-testid="editor-preview-btn"
            className="app-btn app-btn-outline saas-btn-icon"
            onClick={handlePreview}
          >
            <ExternalLink size={16} strokeWidth={2.2} />
            <span>真机舞台预览</span>
          </button>
        </div>
      </div>
    </section>
  );
}
