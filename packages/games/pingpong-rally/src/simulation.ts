export interface PingpongTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly smash: boolean;
}

export interface PingpongPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PingpongRing {
  x: number;
  y: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PingpongRallyState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  rallyCount: number;
  elapsedSec: number;
  durationSec: number;
  playerX: number;
  playerTargetX: number | null;
  playerKeyDir: -1 | 0 | 1;
  aiX: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballSpeed: number;
  smashActive: boolean;
  serveTimer: number;
  serveSeq: number;
  trail: PingpongTrailPoint[];
  popups: PingpongPopup[];
  rings: PingpongRing[];
  bannerText: string;
  bannerTimer: number;
}

export const COURT_LEFT = 85;
export const COURT_RIGHT = 665;
export const COURT_TOP = 95;
export const COURT_BOTTOM = 815;
export const NET_Y = 455;
export const PLAYER_Y = 755;
export const AI_Y = 155;
export const PLAYER_PADDLE_W = 148;
export const AI_PADDLE_W = 122;
export const PADDLE_H = 22;
export const BALL_RADIUS = 13;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: PingpongRallyState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function resetServe(state: PingpongRallyState): void {
  state.serveSeq += 1;
  state.ballX = 375;
  state.ballY = 300;
  state.ballSpeed = 520;
  const dir = state.serveSeq % 2 === 0 ? 1 : -1;
  const angleOffset = (0.18 + ((state.serveSeq % 3) * 0.08)) * dir;
  state.ballVx = Math.sin(angleOffset) * state.ballSpeed;
  state.ballVy = Math.cos(angleOffset) * state.ballSpeed;
  state.smashActive = false;
  state.serveTimer = 0.36;
  state.trail = [];
}

export function createPingpongRallyState(durationSec = 30): PingpongRallyState {
  const state: PingpongRallyState = {
    phase: "idle",
    score: 0,
    combo: 0,
    rallyCount: 0,
    elapsedSec: 0,
    durationSec,
    playerX: 375,
    playerTargetX: null,
    playerKeyDir: 0,
    aiX: 375,
    ballX: 375,
    ballY: 300,
    ballVx: 110,
    ballVy: 510,
    ballSpeed: 520,
    smashActive: false,
    serveTimer: 0,
    serveSeq: 0,
    trail: [],
    popups: [],
    rings: [],
    bannerText: "",
    bannerTimer: 0,
  };
  return state;
}

export function startPingpongRally(state: PingpongRallyState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.rallyCount = 0;
  state.elapsedSec = 0;
  state.playerX = 375;
  state.playerTargetX = null;
  state.playerKeyDir = 0;
  state.aiX = 375;
  state.serveSeq = 0;
  state.popups = [];
  state.rings = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  resetServe(state);
}

export function movePlayerPaddle(state: PingpongRallyState, logicalX: number): void {
  const half = PLAYER_PADDLE_W / 2;
  const clamped = clamp(logicalX, COURT_LEFT + half, COURT_RIGHT - half);
  state.playerTargetX = clamped;
  state.playerX = clamped;
}

export function setPingpongKeyDir(state: PingpongRallyState, dir: -1 | 0 | 1): void {
  state.playerKeyDir = dir;
  if (dir !== 0) {
    state.playerTargetX = null;
  }
}

export interface PingpongStepResult {
  readonly scoreDelta: number;
  readonly playerReturned: boolean;
  readonly smashTriggered: boolean;
  readonly aiBeaten: boolean;
  readonly playerMissed: boolean;
  readonly ended: boolean;
}

export function stepPingpongRally(state: PingpongRallyState, dt: number): PingpongStepResult {
  if (state.phase !== "playing") {
    return {
      scoreDelta: 0,
      playerReturned: false,
      smashTriggered: false,
      aiBeaten: false,
      playerMissed: false,
      ended: false,
    };
  }

  let scoreDelta = 0;
  let playerReturned = false;
  let smashTriggered = false;
  let aiBeaten = false;
  let playerMissed = false;

  state.elapsedSec += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Move player paddle from keyboard if active
  const pHalf = PLAYER_PADDLE_W / 2;
  if (state.playerKeyDir !== 0) {
    state.playerX = clamp(
      state.playerX + state.playerKeyDir * 680 * dt,
      COURT_LEFT + pHalf,
      COURT_RIGHT - pHalf,
    );
  } else if (state.playerTargetX !== null) {
    state.playerX = clamp(state.playerTargetX, COURT_LEFT + pHalf, COURT_RIGHT - pHalf);
  }

  // Update visual effects
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const p = state.popups[i]!;
    p.timer -= dt;
    p.y -= 44 * dt;
    if (p.timer <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i]!;
    r.timer -= dt;
    if (r.timer <= 0) state.rings.splice(i, 1);
  }

  // AI paddle tracks incoming ball with bounded agility (slower vs smash so player can beat AI!)
  const aiHalf = AI_PADDLE_W / 2;
  const aiGoalX = state.ballVy < 0 ? state.ballX : 375 + (state.ballX - 375) * 0.35;
  const aiMaxSpeed = state.smashActive ? 320 : 445;
  const aiDiff = aiGoalX - state.aiX;
  const aiStep = clamp(aiDiff, -aiMaxSpeed * dt, aiMaxSpeed * dt);
  state.aiX = clamp(state.aiX + aiStep, COURT_LEFT + aiHalf, COURT_RIGHT - aiHalf);

  if (state.serveTimer > 0) {
    state.serveTimer = Math.max(0, state.serveTimer - dt);
  } else {
    // Substep ball for crisp paddle detection
    const substeps = 2;
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s += 1) {
      state.ballX += state.ballVx * subDt;
      state.ballY += state.ballVy * subDt;

      // Side wall cushion bounce
      if (state.ballX - BALL_RADIUS < COURT_LEFT) {
        state.ballX = COURT_LEFT + BALL_RADIUS;
        state.ballVx = Math.abs(state.ballVx);
      } else if (state.ballX + BALL_RADIUS > COURT_RIGHT) {
        state.ballX = COURT_RIGHT - BALL_RADIUS;
        state.ballVx = -Math.abs(state.ballVx);
      }

      // Player paddle collision
      const paddleTop = PLAYER_Y - PADDLE_H / 2 - BALL_RADIUS;
      const paddleBottom = PLAYER_Y + PADDLE_H / 2 + BALL_RADIUS;
      if (
        state.ballVy > 0 &&
        state.ballY >= paddleTop &&
        state.ballY <= paddleBottom &&
        Math.abs(state.ballX - state.playerX) <= pHalf + BALL_RADIUS * 0.7
      ) {
        const offset = clamp((state.ballX - state.playerX) / pHalf, -1, 1);
        const isSweetSpot = Math.abs(offset) <= 0.35;
        playerReturned = true;
        state.rallyCount += 1;
        state.combo += 1;

        if (isSweetSpot) {
          smashTriggered = true;
          state.smashActive = true;
          state.ballSpeed = Math.min(940, Math.max(720, state.ballSpeed * 1.18 + 80));
          const gain = addScore(state, 25 + Math.min(20, (state.combo - 1) * 3));
          scoreDelta += gain;
          state.bannerText = state.combo >= 3 ? `金色扣杀 x${state.combo}!` : "金色扣杀 SMASH!";
          state.bannerTimer = 0.65;
          state.rings.push({ x: state.ballX, y: PLAYER_Y - 10, color: "#FDE047", timer: 0.38, maxTimer: 0.38 });
          state.popups.push({
            x: clamp(state.ballX, 150, 600),
            y: PLAYER_Y - 46,
            text: `+${gain} 扣杀!`,
            color: "#FDE047",
            timer: 0.72,
            maxTimer: 0.72,
          });
        } else {
          state.smashActive = false;
          state.ballSpeed = Math.min(780, Math.max(540, state.ballSpeed * 1.04 + 12));
          const gain = addScore(state, 12 + Math.min(12, (state.combo - 1) * 2));
          scoreDelta += gain;
          state.rings.push({ x: state.ballX, y: PLAYER_Y - 10, color: "#38BDF8", timer: 0.28, maxTimer: 0.28 });
          state.popups.push({
            x: clamp(state.ballX, 150, 600),
            y: PLAYER_Y - 42,
            text: `+${gain}`,
            color: "#BAE6FD",
            timer: 0.6,
            maxTimer: 0.6,
          });
        }

        // Angled shot: sweet spot adds sharp corner targeting opposite AI position
        const steer = isSweetSpot
          ? (state.aiX >= 375 ? -0.58 : 0.58) + offset * 0.4
          : offset * 0.88;
        const maxAngle = 0.9; // ~51 deg
        const angle = clamp(steer, -maxAngle, maxAngle);
        state.ballVx = Math.sin(angle) * state.ballSpeed;
        state.ballVy = -Math.cos(angle) * state.ballSpeed;
        state.ballY = paddleTop - 1;
      }

      // AI paddle collision
      const aiTop = AI_Y - PADDLE_H / 2 - BALL_RADIUS;
      const aiBottom = AI_Y + PADDLE_H / 2 + BALL_RADIUS;
      if (
        state.ballVy < 0 &&
        state.ballY <= aiBottom &&
        state.ballY >= aiTop &&
        Math.abs(state.ballX - state.aiX) <= aiHalf + BALL_RADIUS * 0.55
      ) {
        const offset = clamp((state.ballX - state.aiX) / aiHalf, -1, 1);
        state.smashActive = false;
        state.ballSpeed = Math.min(760, Math.max(520, state.ballSpeed * 0.98 + 15));
        const returnAngle = clamp(offset * 0.72 + ((state.rallyCount % 3) - 1) * 0.16, -0.78, 0.78);
        state.ballVx = Math.sin(returnAngle) * state.ballSpeed;
        state.ballVy = Math.cos(returnAngle) * state.ballSpeed;
        state.ballY = aiBottom + 1;
        state.rings.push({ x: state.ballX, y: AI_Y + 10, color: "#93C5FD", timer: 0.24, maxTimer: 0.24 });
      }

      // Point won (beat AI)
      if (state.ballY < COURT_TOP - BALL_RADIUS) {
        aiBeaten = true;
        state.combo += 1;
        const gain = addScore(state, 35);
        scoreDelta += gain;
        state.bannerText = `得分制胜! +${gain}`;
        state.bannerTimer = 0.78;
        state.rings.push({ x: clamp(state.ballX, 130, 620), y: COURT_TOP + 20, color: "#FDE047", timer: 0.45, maxTimer: 0.45 });
        state.popups.push({
          x: clamp(state.ballX, 150, 600),
          y: COURT_TOP + 45,
          text: `+${gain} 击穿防线!`,
          color: "#FDE047",
          timer: 0.85,
          maxTimer: 0.85,
        });
        resetServe(state);
        break;
      }

      // Player miss
      if (state.ballY > COURT_BOTTOM + BALL_RADIUS) {
        playerMissed = true;
        state.combo = 0;
        state.rallyCount = 0;
        state.bannerText = "漏球 · 重新发球";
        state.bannerTimer = 0.55;
        resetServe(state);
        break;
      }
    }

    state.trail.push({ x: state.ballX, y: state.ballY, smash: state.smashActive });
    if (state.trail.length > 12) state.trail.shift();
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, playerReturned, smashTriggered, aiBeaten, playerMissed, ended: true };
  }

  return { scoreDelta, playerReturned, smashTriggered, aiBeaten, playerMissed, ended: false };
}
