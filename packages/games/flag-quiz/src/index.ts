import type { GameEvent, GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { flagQuizManifest, resolveFlagQuizSkin } from "./manifest.js";

const QS = [
  { clue: "埃菲尔铁塔所在国家", opts: ["法国", "意大利", "德国", "英国"], ans: "法国" },
  { clue: "金字塔与狮身人面像", opts: ["埃及", "希腊", "印度", "巴西"], ans: "埃及" },
  { clue: "富士山与樱花之国", opts: ["日本", "韩国", "泰国", "越南"], ans: "日本" },
  { clue: "悉尼歌剧院位于", opts: ["澳大利亚", "新西兰", "加拿大", "美国"], ans: "澳大利亚" },
  { clue: "长城与故宫所在国", opts: ["中国", "蒙古", "俄罗斯", "韩国"], ans: "中国" },
];
export class FlagQuizController {
  score = 0; combo = 0; elapsedMs = 0; idx = 0; phase: "idle" | "playing" | "ended" = "idle";
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly durSec: number, private readonly onEmit: (e: GameEvent) => void, private readonly onUi?: () => void) {}
  cur() { return QS[this.idx % QS.length]!; }
  start(): void { this.stop(); this.score = 0; this.combo = 0; this.elapsedMs = 0; this.idx = 0; this.phase = "playing"; const totalMs = Math.max(1, this.durSec * 1000); this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 }); this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 }); this.timer = setInterval(() => this.tick(100), 100); this.onUi?.(); }
  pick(ans: string): boolean {
    if (this.phase !== "playing") return false;
    const ok = ans === this.cur().ans;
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
export const flagQuizModule: GameModule = {
  manifest: flagQuizManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const root = doc.createElement("div"); root.style.cssText = "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div"); card.style.cssText = "width:300px;padding:22px 16px;border-radius:20px;background:rgba(11,17,32,0.88);border:2px solid #facc15;color:#fef08a;font-size:20px;font-weight:900;text-align:center;";
    const grid = doc.createElement("div"); grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:280px;";
    const sync = () => {
      const q = ctrl.cur(); card.textContent = q.clue; grid.textContent = "";
      q.opts.forEach((opt) => {
        const b = doc.createElement("button"); b.type = "button"; b.textContent = opt;
        b.style.cssText = "height:60px;border-radius:14px;border:2px solid #facc15;background:linear-gradient(150deg,#2563eb,#1e3a8a);color:#fff;font-size:18px;font-weight:900;cursor:pointer;";
        b.addEventListener("click", () => ctrl.pick(opt)); grid.appendChild(b);
      });
    };
    const ctrl = new FlagQuizController(ctx.snapshot.rules.gameDurationSec ?? 30, (e) => ctx.emit(e), sync);
    root.appendChild(card); root.appendChild(grid); ctx.container.textContent = ""; ctx.container.appendChild(root); sync();
    return { start: () => ctrl.start(), pause: () => ctrl.pause(), resume: () => ctrl.resume(), reset: () => ctrl.reset(), setMuted: () => {}, applySkin: (s) => { resolveFlagQuizSkin(s); }, dispatch: (_c: ShellCommand) => {}, destroy: () => { ctrl.stop(); root.remove(); } };
  },
};
export { DEFAULT_FLAG_QUIZ_SKIN, flagQuizEngineParamsSchema, engineParamsSchema, flagQuizManifest, resolveFlagQuizSkin } from "./manifest.js";
