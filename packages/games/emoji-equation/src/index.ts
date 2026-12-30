import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { emojiEquationManifest, resolveEmojiEquationSkin } from "./manifest.js";

const QUESTIONS = [
  { q: "🍎 + 🍎 = 10，🍎 = ?", opts: [4, 5, 6, 8], ans: 5 },
  { q: "⭐ × 3 = 18，⭐ = ?", opts: [5, 6, 7, 9], ans: 6 },
  { q: "💎 + 💎 + 💎 = 24，💎 = ?", opts: [6, 7, 8, 9], ans: 8 },
  { q: "🎁 × 2 + 4 = 20，🎁 = ?", opts: [7, 8, 9, 10], ans: 8 },
  { q: "🍀 + 🍀 = 14，🍀 = ?", opts: [6, 7, 8, 9], ans: 7 },
];
export class EmojiEquationController {
  score = 0; combo = 0; elapsedMs = 0; idx = 0; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  cur() { return QUESTIONS[this.idx % QUESTIONS.length]!; }
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.idx = 0; this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  answer(val: number): boolean {
    if (this.phase !== "playing") return false;
    const ok = val === this.cur().ans;
    if (ok) { this.combo += 1; const g = Math.min(2000 - this.score, 20 + Math.min(10, (this.combo - 1) * 5)); this.score += g; this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo }); }
    else { this.combo = 0; }
    this.idx += 1; this.onUi?.(); return ok;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const emojiEquationModule: GameModule = {
  manifest: emojiEquationManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div"); card.style.cssText = "width:300px;padding:24px 16px;border-radius:22px;background:rgba(15,23,42,0.86);border:2px solid #facc15;text-align:center;font-size:24px;font-weight:900;color:#fef08a;";
    const grid = doc.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:280px;";
    const sync = () => {
      const q = ctrl.cur(); card.textContent = q.q; grid.textContent = "";
      q.opts.forEach((opt) => {
        const b = doc.createElement("button"); b.type = "button"; b.textContent = String(opt);
        b.style.cssText = "height:64px;border-radius:16px;border:2px solid #fde047;background:linear-gradient(150deg,#2563eb,#1e3a8a);color:#fff;font-size:26px;font-weight:900;cursor:pointer;";
        b.addEventListener("click", () => ctrl.answer(opt)); grid.appendChild(b);
      });
    };
    const ctrl = new EmojiEquationController(ctx.snapshot.rules.gameDurationSec ?? 30, (e) => ctx.emit(e), sync);
    root.appendChild(card); root.appendChild(grid); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveEmojiEquationSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_EMOJI_EQUATION_SKIN, emojiEquationEngineParamsSchema, engineParamsSchema, emojiEquationManifest, resolveEmojiEquationSkin } from "./manifest.js";
