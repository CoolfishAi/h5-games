import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { stopWatchManifest, resolveStopWatchSkin } from "./manifest.js";

export class StopWatchController {
  score = 0; combo = 0; elapsedMs = 0; targetMs = 3000; currentMs = 0; msg = "卡点急停在 3.00 秒"; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.currentMs = 0; this.targetMs = 3000; this.phase = "playing"; this.msg = "卡点急停在 3.00 秒！"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(50), 50); this.onUi?.(); }
  hit(): number {
    if (this.phase !== "playing") return 0;
    const diff = Math.abs(this.currentMs - this.targetMs);
    const gain = Math.min(2000 - this.score, diff <= 180 ? 35 : diff <= 450 ? 22 : 12);
    this.combo = diff <= 450 ? this.combo + 1 : 0; this.score += gain;
    this.msg = `偏差 ${diff}ms · +${gain}分`;
    this.currentMs = 0; this.targetMs = [2000, 3000, 4000][(this.score / 12) | 0 % 3] ?? 3000;
    this.onEmit({ kind: "score", score: this.score, delta: gain, combo: this.combo }); this.onUi?.(); return gain;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; this.currentMs = (this.currentMs + ms) % 5000; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } else this.onUi?.(); }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(50), 50); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.currentMs = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const stopWatchModule: GameModule = {
  manifest: stopWatchManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div");
    root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px;";
    const target = doc.createElement("div"); target.style.cssText = "font-size:15px;font-weight:800;color:#fef08a;";
    const dial = doc.createElement("div"); dial.style.cssText = "width:220px;height:220px;border-radius:999px;border:6px solid #38bdf8;background:rgba(2,6,23,0.85);display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:900;color:#facc15;font-variant-numeric:tabular-nums;";
    const btn = doc.createElement("button"); btn.type = "button"; btn.textContent = "急停卡点!";
    btn.style.cssText = "width:220px;height:54px;border:none;border-radius:999px;background:linear-gradient(135deg,#facc15,#0ea5e9);color:#0f172a;font-size:19px;font-weight:900;cursor:pointer;";
    btn.addEventListener("click", () => ctrl.hit());
    const sync = () => { target.textContent = ctrl.msg + ` (目标 ${(ctrl.targetMs / 1000).toFixed(2)}s)`; dial.textContent = (ctrl.currentMs / 1000).toFixed(2); };
    const ctrl = new StopWatchController(ctx.snapshot.rules.gameDurationSec ?? 30, (e) => ctx.emit(e), sync);
    root.appendChild(target); root.appendChild(dial); root.appendChild(btn); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveStopWatchSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_STOP_WATCH_SKIN, stopWatchEngineParamsSchema, engineParamsSchema, stopWatchManifest, resolveStopWatchSkin } from "./manifest.js";
