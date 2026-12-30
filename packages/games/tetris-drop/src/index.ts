import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { tetrisDropManifest, resolveTetrisDropSkin } from "./manifest.js";

const COLS = 6; const ROWS = 6;
export class TetrisDropController {
  score = 0; combo = 0; elapsedMs = 0; col = 2; row = 0; board: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(false)); phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.col = 2; this.row = 0; this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(false)); this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(250), 250); this.onUi?.(); }
  move(dx: number): void { if (this.phase === "playing") { this.col = Math.max(0, Math.min(COLS - 1, this.col + dx)); this.onUi?.(); } }
  drop(): void {
    if (this.phase !== "playing") return;
    let r = ROWS - 1; while (r > 0 && this.board[r]![this.col]) r -= 1;
    this.board[r]![this.col] = true; this.row = 0;
    const g = Math.min(2000 - this.score, 10); this.score += g; this.combo += 1;
    if (this.board[r]!.every(Boolean)) { this.board.splice(r, 1); this.board.unshift(Array(COLS).fill(false)); const b = Math.min(2000 - this.score, 40); this.score += b; this.onEmit({ kind: "score", score: this.score, delta: g + b, combo: this.combo }); }
    else this.onEmit({ kind: "score", score: this.score, delta: g, combo: this.combo });
    if (this.board[0]!.every(Boolean)) this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    this.onUi?.();
  }
  tick(ms: number): void { if (this.phase !== "playing") return; this.elapsedMs += ms; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: Math.max(0, totalMs - this.elapsedMs), elapsedMs: Math.min(totalMs, this.elapsedMs), progress: Math.min(1, this.elapsedMs / totalMs) }); if (this.elapsedMs >= totalMs) { this.phase = "ended"; this.stop(); this.onEmit({ kind: "finish", score: this.score, durationMs: this.elapsedMs }); this.onUi?.(); } }
  pause(): void { this.stop(); }
  resume(): void { if (this.phase === "playing" && !this.timer) this.timer = setInterval(() => this.tick(250), 250); }
  reset(): void { this.stop(); this.phase = "idle"; this.score = 0; this.combo = 0; this.onUi?.(); }
  stop(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
}
export const tetrisDropModule: GameModule = {
  manifest: tetrisDropManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;";
    const grid = doc.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:repeat(6,38px);gap:4px;padding:10px;border-radius:16px;background:rgba(15,23,42,0.8);border:2px solid #22d3ee;";
    const bar = doc.createElement("div"); bar.style.cssText = "display:flex;gap:12px;";
    const mk = (txt: string, fn: () => void) => { const b = doc.createElement("button"); b.type = "button"; b.textContent = txt; b.style.cssText = "padding:10px 22px;border-radius:999px;border:2px solid #22d3ee;background:#ec4899;color:#fff;font-weight:900;cursor:pointer;"; b.addEventListener("click", fn); return b; };
    bar.appendChild(mk("← 左移", () => ctrl.move(-1))); bar.appendChild(mk("⬇ 速降", () => ctrl.drop())); bar.appendChild(mk("右移 →", () => ctrl.move(1)));
    const sync = () => {
      grid.textContent = "";
      for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) {
        const d = doc.createElement("div");
        const active = r === 0 && c === ctrl.col; const filled = ctrl.board[r]![c];
        d.style.cssText = `width:38px;height:38px;border-radius:8px;background:${active ? "#22d3ee" : filled ? "#ec4899" : "rgba(255,255,255,0.08)"};`;
        grid.appendChild(d);
      }
    };
    const ctrl = new TetrisDropController(ctx.snapshot.rules.gameDurationSec ?? 45, (e) => ctx.emit(e), sync);
    root.appendChild(grid); root.appendChild(bar); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveTetrisDropSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_TETRIS_DROP_SKIN, tetrisDropEngineParamsSchema, engineParamsSchema, tetrisDropManifest, resolveTetrisDropSkin } from "./manifest.js";
