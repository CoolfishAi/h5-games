import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { cupShuffleManifest, resolveCupShuffleSkin } from "./manifest.js";

export class CupShuffleController {
  score = 0; combo = 0; elapsedMs = 0; ballIdx = 1; msg = "金球躲在几号杯下？"; phase: "idle" | "playing" | "ended" = "idle";
  private rng = 71; private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  private next(): number { this.rng = (this.rng * 1664525 + 1013904223) >>> 0; return this.rng % 3; }
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.phase = "playing"; this.ballIdx = this.next(); this.msg = `提示：上轮闪烁后请猜（1~3号杯）`; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  pick(idx: number): boolean {
    if (this.phase !== "playing") return false;
    const hit = idx === this.ballIdx;
    if (hit) { this.combo += 1; const g = Math.min(2000 - this.score, 25 + Math.min(15, (this.combo - 1) * 5)); this.score += g; this.msg = `猜中啦！+${g}分`; this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo }); }
    else { this.combo = 0; const g = Math.min(2000 - this.score, 5); this.score += g; this.msg = `差一点！金球在 ${this.ballIdx + 1} 号杯`; this.onEmit({ kind: "score", score: this.score, delta: g, combo: 0 }); }
    this.ballIdx = this.next(); this.onUi?.(); return hit;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const cupShuffleModule: GameModule = {
  manifest: cupShuffleManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div");
    root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:14px;";
    const hint = doc.createElement("div");
    hint.style.cssText = "padding:8px 16px;border-radius:999px;background:rgba(28,10,0,0.78);border:1px solid #facc15;color:#fef08a;font-size:13px;font-weight:700;";
    const row = doc.createElement("div");
    row.style.cssText = "display:flex;gap:14px;align-items:flex-end;";
    [0, 1, 2].forEach((i) => {
      const b = doc.createElement("button"); b.type = "button";
      b.style.cssText = "width:92px;height:132px;border-radius:20px 20px 10px 10px;border:2px solid #facc15;background:linear-gradient(160deg,#f59e0b,#92400e);color:#fffbeb;font-weight:900;font-size:18px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;";
      const img = doc.createElement("img"); img.src = "/assets/nano-banana/prop-golden-cup.png"; img.alt = "金杯";
      img.style.cssText = "width:64px;height:64px;object-fit:contain;pointer-events:none;";
      img.onerror = () => { img.style.display = "none"; };
      const lbl = doc.createElement("span"); lbl.textContent = `${i + 1}号杯`;
      b.appendChild(img); b.appendChild(lbl); b.addEventListener("click", () => ctrl.pick(i)); row.appendChild(b);
    });
    const sync = () => { hint.textContent = ctrl.msg; };
    const ctrl = new CupShuffleController(ctx.snapshot.rules.gameDurationSec ?? 30, (e) => ctx.emit(e), sync);
    root.appendChild(hint); root.appendChild(row); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveCupShuffleSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_CUP_SHUFFLE_SKIN, cupShuffleEngineParamsSchema, engineParamsSchema, cupShuffleManifest, resolveCupShuffleSkin } from "./manifest.js";
