import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { simonBeatsManifest, resolveSimonBeatsSkin } from "./manifest.js";

export class SimonBeatsController {
  score = 0; combo = 0; elapsedMs = 0; seq: number[] = []; inputIdx = 0; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.phase = "playing"; this.seq = [0, 2]; this.inputIdx = 0; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  press(idx: number): boolean {
    if (this.phase !== "playing") return false;
    if (this.seq[this.inputIdx] === idx) {
      this.inputIdx += 1; this.combo += 1;
      const g = Math.min(2000 - this.score, 15 + Math.min(10, (this.combo - 1) * 2));
      this.score += g; this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo });
      if (this.inputIdx >= this.seq.length) { this.inputIdx = 0; this.seq.push((this.seq.length * 3 + idx + 1) % 4); if (this.seq.length > 6) this.seq = [idx, (idx + 1) % 4, (idx + 3) % 4]; }
      this.onUi?.(); return true;
    }
    this.combo = 0; this.inputIdx = 0; this.onUi?.(); return false;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
const PADS = ["#F43F5E", "#38BDF8", "#FACC15", "#34D399"];
const LABELS = ["红灯", "蓝灯", "黄灯", "绿灯"];
export const simonBeatsModule: GameModule = {
  manifest: simonBeatsManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div");
    root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:12px;";
    const hint = doc.createElement("div");
    hint.style.cssText = "padding:6px 14px;border-radius:999px;background:rgba(15,23,42,0.75);color:#fef08a;font-size:12px;font-weight:700;";
    const grid = doc.createElement("div");
    grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:280px;";
    const btns = PADS.map((col, i) => {
      const b = doc.createElement("button"); b.type = "button"; b.textContent = LABELS[i]!;
      b.style.cssText = `height:120px;border-radius:22px;border:3px solid rgba(255,255,255,0.35);background:${col};color:#fff;font-size:18px;font-weight:900;cursor:pointer;`;
      b.addEventListener("click", () => ctrl.press(i)); grid.appendChild(b); return b;
    });
    const sync = () => {
      const next = ctrl.seq[ctrl.inputIdx];
      hint.textContent = `请点击：${ctrl.seq.map((s, idx) => (idx === ctrl.inputIdx ? `【${LABELS[s]}】` : LABELS[s])).join(" → ")}`;
      btns.forEach((b, i) => { b.style.opacity = i === next ? "1" : "0.62"; b.style.transform = i === next ? "scale(1.04)" : "scale(1)"; });
    };
    const ctrl = new SimonBeatsController(ctx.snapshot.rules.gameDurationSec ?? 35, (e) => ctx.emit(e), sync);
    root.appendChild(hint); root.appendChild(grid); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveSimonBeatsSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_SIMON_BEATS_SKIN, simonBeatsEngineParamsSchema, engineParamsSchema, simonBeatsManifest, resolveSimonBeatsSkin } from "./manifest.js";
