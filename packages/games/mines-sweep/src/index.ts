import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { minesSweepManifest, resolveMinesSweepSkin } from "./manifest.js";

export class MinesSweepController {
  score = 0; combo = 0; elapsedMs = 0; opened = new Set<number>(); mines = new Set<number>([3, 7, 11, 14]); phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.opened.clear(); this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  open(idx: number): boolean {
    if (this.phase !== "playing" || this.opened.has(idx)) return false;
    this.opened.add(idx);
    if (this.mines.has(idx)) { this.combo = 0; this.onUi?.(); return false; }
    this.combo += 1; const g = Math.min(2000 - this.score, 15 + Math.min(10, (this.combo - 1) * 2)); this.score += g;
    this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo });
    if (this.opened.size >= 12) this.opened.clear();
    this.onUi?.(); return true;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.opened.clear(); this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const minesSweepModule: GameModule = {
  manifest: minesSweepManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const grid = doc.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:10px;width:288px;margin:auto;padding:12px;";
    const sync = () => {
      grid.textContent = "";
      for (let i = 0; i < 16; i += 1) {
        const b = doc.createElement("button"); b.type = "button";
        const isOpen = ctrl.opened.has(i); const isMine = ctrl.mines.has(i);
        b.textContent = !isOpen ? "？" : isMine ? "💥" : "💎";
        b.style.cssText = `height:62px;border-radius:14px;border:2px solid ${isOpen ? (isMine ? "#f43f5e" : "#facc15") : "rgba(255,255,255,0.35)"};background:${isOpen ? (isMine ? "rgba(159,18,57,0.85)" : "rgba(16,185,129,0.8)") : "rgba(6,78,59,0.78)"};color:#fffbeb;font-size:24px;font-weight:900;cursor:pointer;`;
        b.addEventListener("click", () => ctrl.open(i)); grid.appendChild(b);
      }
    };
    const ctrl = new MinesSweepController(ctx.snapshot.rules.gameDurationSec ?? 35, (e) => ctx.emit(e), sync);
    const wrap = doc.createElement("div"); wrap.style.cssText = "width:100%;height:100%;display:flex;align-items:center;justify-content:center;"; wrap.appendChild(grid);
    ctx.container.textContent = ""; ctx.container.appendChild(wrap); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveMinesSweepSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); wrap.remove(); } };
  },
};
export { DEFAULT_MINES_SWEEP_SKIN, minesSweepEngineParamsSchema, engineParamsSchema, minesSweepManifest, resolveMinesSweepSkin } from "./manifest.js";
