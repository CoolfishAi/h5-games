import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { waterSortManifest, resolveWaterSortSkin } from "./manifest.js";

const COLORS = ["#F43F5E", "#38BDF8", "#FACC15", "#34D399"];
export class WaterSortController {
  score = 0; combo = 0; elapsedMs = 0; selected: number | null = null; phase: "idle" | "playing" | "ended" = "idle";
  tubes: number[][] = [[0, 1, 0, 1], [1, 0, 1, 0], [2, 3, 2], [3, 2, 3], []];
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.selected = null; this.tubes = [[0, 1, 0], [1, 0, 1], [2, 3, 2], [3, 2, 3], []]; this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  tap(idx: number): boolean {
    if (this.phase !== "playing") return false;
    if (this.selected === null) { if (this.tubes[idx]?.length) this.selected = idx; this.onUi?.(); return false; }
    if (this.selected === idx) { this.selected = null; this.onUi?.(); return false; }
    const from = this.tubes[this.selected]!; const to = this.tubes[idx]!;
    if (from.length > 0 && to.length < 4 && (to.length === 0 || to[to.length - 1] === from[from.length - 1])) {
      to.push(from.pop()!); this.combo += 1;
      const bonus = to.length >= 3 && to.every((c) => c === to[0]) ? 25 : 10;
      const g = Math.min(2000 - this.score, bonus); this.score += g;
      this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo });
      this.selected = null; this.onUi?.(); return true;
    }
    this.selected = null; this.combo = 0; this.onUi?.(); return false;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.selected = null; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const waterSortModule: GameModule = {
  manifest: waterSortManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;align-items:center;justify-content:center;gap:12px;padding:14px;";
    const sync = () => {
      root.textContent = "";
      ctrl.tubes.forEach((tube, i) => {
        const btn = doc.createElement("button"); btn.type = "button";
        btn.style.cssText = `width:52px;height:190px;border-radius:10px 10px 26px 26px;border:3px solid ${ctrl.selected === i ? "#facc15" : "rgba(255,255,255,0.45)"};background:rgba(15,23,42,0.55);display:flex;flex-direction:column-reverse;gap:4px;padding:6px;cursor:pointer;transform:${ctrl.selected === i ? "translateY(-10px)" : "none"};`;
        tube.forEach((c) => { const seg = doc.createElement("div"); seg.style.cssText = `height:36px;border-radius:8px;background:${COLORS[c]};`; btn.appendChild(seg); });
        btn.addEventListener("click", () => ctrl.tap(i)); root.appendChild(btn);
      });
    };
    const ctrl = new WaterSortController(ctx.snapshot.rules.gameDurationSec ?? 45, (e) => ctx.emit(e), sync);
    ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveWaterSortSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_WATER_SORT_SKIN, waterSortEngineParamsSchema, engineParamsSchema, waterSortManifest, resolveWaterSortSkin } from "./manifest.js";
