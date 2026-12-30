import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export interface FestiveRiddle {
  readonly id: string;
  readonly prompt: string;
  readonly hint: string;
  readonly options: readonly [string, string, string];
  readonly answerIndex: number;
}

export const FESTIVE_RIDDLES: readonly FestiveRiddle[] = [
  {
    id: "riddle-yuanxiao",
    prompt: "白白胖胖圆滚滚，锅里浮沉甜如蜜（打一节日美食）",
    hint: "元宵节必备",
    options: ["汤圆", "粽子", "月饼"],
    answerIndex: 0,
  },
  {
    id: "riddle-lantern",
    prompt: "红衣金穗高高挂，夜里开花不谢花（打一游园物品）",
    hint: "灯会主角",
    options: ["折扇", "宫灯", "油纸伞"],
    answerIndex: 1,
  },
  {
    id: "riddle-moon",
    prompt: "有时落在山腰，有时挂在树梢，十五圆如玉盘（打一天象）",
    hint: "赏月佳节",
    options: ["北斗", "彩虹", "明月"],
    answerIndex: 2,
  },
  {
    id: "riddle-fu",
    prompt: "新年门前倒着贴，寓意财喜滚滚来（打一汉字）",
    hint: "新春吉兆",
    options: ["福", "春", "喜"],
    answerIndex: 0,
  },
  {
    id: "riddle-firework",
    prompt: "直冲云霄绽银花，一声喜庆满城霞（打一节庆物）",
    hint: "夜空绚烂",
    options: ["风筝", "烟花", "孔明灯"],
    answerIndex: 1,
  },
];

export type LanternRiddleState =
  | { readonly kind: "idle"; readonly riddleIndex: number }
  | {
      readonly kind: "requesting";
      readonly riddleIndex: number;
      readonly selectedIndex: number;
    }
  | {
      readonly kind: "animating";
      readonly riddleIndex: number;
      readonly selectedIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly riddleIndex: number;
      readonly selectedIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
      readonly feedbackText: string;
    };

export const LANTERN_FEEDBACK_TEXT = "猜谜助兴 · 好运降临";

export function resolveLanternRiddlePrizeIndex(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): number {
  if (prizes.length === 0) return -1;
  if (outcome.kind === "win") {
    const idx = prizes.findIndex((p) => p.prizeId === outcome.record.prizeId);
    return idx >= 0 ? idx : 0;
  }
  if (outcome.prizeId !== null) {
    const idx = prizes.findIndex((p) => p.prizeId === outcome.prizeId);
    if (idx >= 0) return idx;
  }
  const missIdx = prizes.findIndex((p) => p.kind === "none");
  return missIdx >= 0 ? missIdx : prizes.length - 1;
}

export interface LanternRiddleControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly revealDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: LanternRiddleState) => void;
}

export class LanternRiddleController {
  private readonly revealDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: LanternRiddleState) => void) | undefined;
  private state: LanternRiddleState = { kind: "idle", riddleIndex: 0 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextRiddleIndex = 0;

  constructor(options: LanternRiddleControllerOptions) {
    this.revealDurationMs = Math.max(
      700,
      Math.min(2400, options.revealDurationMs ?? 1100),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): LanternRiddleState {
    return this.state;
  }

  getCurrentRiddle(): FestiveRiddle {
    return FESTIVE_RIDDLES[this.state.riddleIndex % FESTIVE_RIDDLES.length]!;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestReveal(optionIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") {
      return false;
    }
    const riddleIdx =
      this.state.kind === "revealed"
        ? this.nextRiddleIndex % FESTIVE_RIDDLES.length
        : this.state.riddleIndex;
    const clampedOption =
      optionIndex !== undefined
        ? Math.max(0, Math.min(2, optionIndex))
        : FESTIVE_RIDDLES[riddleIdx]!.answerIndex;
    this.setState({
      kind: "requesting",
      riddleIndex: riddleIdx,
      selectedIndex: clampedOption,
    });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const riddleIndex =
      this.state.kind === "requesting" || this.state.kind === "animating"
        ? this.state.riddleIndex
        : this.nextRiddleIndex % FESTIVE_RIDDLES.length;
    const selectedIndex =
      this.state.kind === "requesting" || this.state.kind === "animating"
        ? this.state.selectedIndex
        : FESTIVE_RIDDLES[riddleIndex]!.answerIndex;

    this.setState({
      kind: "animating",
      riddleIndex,
      selectedIndex,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });

    this.timer = setTimeout(() => {
      this.timer = null;
      this.nextRiddleIndex = (riddleIndex + 1) % FESTIVE_RIDDLES.length;
      this.setState({
        kind: "revealed",
        riddleIndex,
        selectedIndex,
        prizeId: command.prizeId,
        outcome: command.outcome,
        feedbackText: LANTERN_FEEDBACK_TEXT,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.revealDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.nextRiddleIndex = 0;
    this.setState({ kind: "idle", riddleIndex: 0 });
  }

  destroy(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private setState(next: LanternRiddleState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
