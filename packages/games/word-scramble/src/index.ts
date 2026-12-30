import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { wordScrambleManifest, resolveWordScrambleSkin } from "./manifest.js";

const IDIOMS = ["福寿安康", "步步高升", "金玉满堂", "心想事成", "好运连连", "锦上添花"];
export class WordScrambleController {
  score = 0; combo = 0; elapsedMs = 0; roundIdx = 0; progress = 0; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  current(): string { return IDIOMS[this.roundIdx % IDIOMS.length]!; }
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.roundIdx = 0; this.progress = 0; this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  pick(ch: string): boolean {
    if (this.phase !== "playing") return false;
    const word = this.current();
    if (word[this.progress] === ch) {
      this.progress += 1; this.combo += 1;
      const g = Math.min(2000 - this.score, this.progress === 4 ? 25 : 8);
      this.score += g; this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo });
      if (this.progress >= 4) { this.roundIdx += 1; this.progress = 0; }
      this.onUi?.(); return true;
    }
    this.combo = 0; this.onUi?.(); return false;
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(100), 100); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.progress = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const wordScrambleModule: GameModule = {
  manifest: wordScrambleManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const answer = doc.createElement("div"); answer.style.cssText = "display:flex;gap:10px;";
    const grid = doc.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:240px;";
    const sync = () => {
      const word = ctrl.current();
      answer.textContent = "";
      for (let i = 0; i < 4; i += 1) {
        const s = doc.createElement("span"); s.textContent = i < ctrl.progress ? word[i]! : "？";
        s.style.cssText = "width:56px;height:56px;border-radius:14px;border:2px solid #fde68a;background:rgba(136,19,55,0.85);color:#fef08a;font-size:26px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;";
        answer.appendChild(s);
      }
      const chars = [word[2]!, word[0]!, word[3]!, word[1]!];
      grid.textContent = "";
      chars.forEach((c) => {
        const b = doc.createElement("button"); b.type = "button"; b.textContent = c;
        b.style.cssText = "height:72px;border-radius:16px;border:2px solid #facc15;background:linear-gradient(150deg,#e11d48,#881337);color:#fffbeb;font-size:28px;font-weight:900;cursor:pointer;";
        b.addEventListener("click", () => ctrl.pick(c)); grid.appendChild(b);
      });
    };
    const ctrl = new WordScrambleController(ctx.snapshot.rules.gameDurationSec ?? 35, (e) => ctx.emit(e), sync);
    root.appendChild(answer); root.appendChild(grid); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveWordScrambleSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_WORD_SCRAMBLE_SKIN, wordScrambleEngineParamsSchema, engineParamsSchema, wordScrambleManifest, resolveWordScrambleSkin } from "./manifest.js";
