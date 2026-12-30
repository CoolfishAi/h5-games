import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { trashSortManifest, resolveTrashSortSkin } from "./manifest.js";

const ITEMS = [
  { name: "易拉罐", bin: 0 }, { name: "废旧电池", bin: 1 }, { name: "香蕉皮", bin: 2 },
  { name: "矿泉水瓶", bin: 0 }, { name: "过期药品", bin: 1 }, { name: "茶叶渣", bin: 2 },
];
const BINS = [{ label: "可回收", color: "#2563EB" }, { label: "有害", color: "#EF4444" }, { label: "厨余", color: "#16A34A" }];
export class TrashSortController {
  score = 0; combo = 0; elapsedMs = 0; idx = 0; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  cur() { return ITEMS[this.idx % ITEMS.length]!; }
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.idx = 0; this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  sort(bin: number): boolean {
    if (this.phase !== "playing") return false;
    const ok = this.cur().bin === bin;
    if (ok) { this.combo += 1; const g = Math.min(2000 - this.score, 20 + Math.min(10, (this.combo - 1) * 5)); this.score += g; this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo }); }
    else this.combo = 0;
    this.idx += 1; this.onUi?.(); return ok;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const trashSortModule: GameModule = {
  manifest: trashSortManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div"); card.style.cssText = "width:240px;padding:22px;border-radius:20px;background:rgba(5,46,22,0.88);border:2px solid #fde047;color:#fef08a;font-size:26px;font-weight:900;text-align:center;";
    const row = doc.createElement("div"); row.style.cssText = "display:flex;gap:10px;width:100%;max-width:320px;";
    BINS.forEach((bin, i) => {
      const b = doc.createElement("button"); b.type = "button"; b.textContent = bin.label;
      b.style.cssText = `flex:1;height:78px;border-radius:16px;border:2px solid rgba(255,255,255,0.45);background:${bin.color};color:#fff;font-size:17px;font-weight:900;cursor:pointer;`;
      b.addEventListener("click", () => ctrl.sort(i)); row.appendChild(b);
    });
    const sync = () => { card.textContent = ctrl.cur().name; };
    const ctrl = new TrashSortController(ctx.snapshot.rules.gameDurationSec ?? 25, (e) => ctx.emit(e), sync);
    root.appendChild(card); root.appendChild(row); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveTrashSortSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_TRASH_SORT_SKIN, trashSortEngineParamsSchema, engineParamsSchema, trashSortManifest, resolveTrashSortSkin } from "./manifest.js";
