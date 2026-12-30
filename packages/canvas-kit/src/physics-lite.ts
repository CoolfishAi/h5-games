import type { Rect } from "./geometry.js";

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Circle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface CircleRectHit {
  readonly hit: boolean;
  readonly normalX: number;
  readonly normalY: number;
  readonly penetration: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function distanceSq(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function circleIntersects(a: Circle, b: Circle): boolean {
  if (a.radius <= 0 || b.radius <= 0) {
    return false;
  }
  const sumR = a.radius + b.radius;
  return distanceSq(a.x, a.y, b.x, b.y) < sumR * sumR;
}

export function circleRectCollision(
  circle: Circle,
  rect: Rect,
): CircleRectHit {
  if (circle.radius <= 0 || rect.width <= 0 || rect.height <= 0) {
    return { hit: false, normalX: 0, normalY: 0, penetration: 0 };
  }

  const closestX = clamp(circle.x, rect.x, rect.x + rect.width);
  const closestY = clamp(circle.y, rect.y, rect.y + rect.height);
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > circle.radius * circle.radius) {
    return { hit: false, normalX: 0, normalY: 0, penetration: 0 };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    return {
      hit: true,
      normalX: dx / dist,
      normalY: dy / dist,
      penetration: circle.radius - dist,
    };
  }

  const leftPen = circle.x - rect.x;
  const rightPen = rect.x + rect.width - circle.x;
  const topPen = circle.y - rect.y;
  const bottomPen = rect.y + rect.height - circle.y;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) {
    return { hit: true, normalX: -1, normalY: 0, penetration: circle.radius + leftPen };
  }
  if (minPen === rightPen) {
    return { hit: true, normalX: 1, normalY: 0, penetration: circle.radius + rightPen };
  }
  if (minPen === topPen) {
    return { hit: true, normalX: 0, normalY: -1, penetration: circle.radius + topPen };
  }
  return { hit: true, normalX: 0, normalY: 1, penetration: circle.radius + bottomPen };
}

export function reflectVelocity(
  vx: number,
  vy: number,
  normalX: number,
  normalY: number,
  restitution = 1,
): Vec2 {
  const len = Math.hypot(normalX, normalY);
  if (len <= 1e-8) {
    return { x: vx, y: vy };
  }
  const nx = normalX / len;
  const ny = normalY / len;
  const dot = vx * nx + vy * ny;
  return {
    x: (vx - 2 * dot * nx) * restitution,
    y: (vy - 2 * dot * ny) * restitution,
  };
}

function cross2d(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

function onSegment(
  px: number,
  py: number,
  qx: number,
  qy: number,
  rx: number,
  ry: number,
): boolean {
  return (
    qx <= Math.max(px, rx) + 1e-9 &&
    qx + 1e-9 >= Math.min(px, rx) &&
    qy <= Math.max(py, ry) + 1e-9 &&
    qy + 1e-9 >= Math.min(py, ry)
  );
}

export function segmentIntersects(a: Segment, b: Segment): boolean {
  const d1 = cross2d(b.x2 - b.x1, b.y2 - b.y1, a.x1 - b.x1, a.y1 - b.y1);
  const d2 = cross2d(b.x2 - b.x1, b.y2 - b.y1, a.x2 - b.x1, a.y2 - b.y1);
  const d3 = cross2d(a.x2 - a.x1, a.y2 - a.y1, b.x1 - a.x1, b.y1 - a.y1);
  const d4 = cross2d(a.x2 - a.x1, a.y2 - a.y1, b.x2 - a.x1, b.y2 - a.y1);

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (Math.abs(d1) <= 1e-9 && onSegment(b.x1, b.y1, a.x1, a.y1, b.x2, b.y2)) {
    return true;
  }
  if (Math.abs(d2) <= 1e-9 && onSegment(b.x1, b.y1, a.x2, a.y2, b.x2, b.y2)) {
    return true;
  }
  if (Math.abs(d3) <= 1e-9 && onSegment(a.x1, a.y1, b.x1, b.y1, a.x2, a.y2)) {
    return true;
  }
  if (Math.abs(d4) <= 1e-9 && onSegment(a.x1, a.y1, b.x2, b.y2, a.x2, a.y2)) {
    return true;
  }
  return false;
}

export function segmentCircleIntersects(
  segment: Segment,
  circle: Circle,
): boolean {
  if (circle.radius <= 0) {
    return false;
  }
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    return distanceSq(segment.x1, segment.y1, circle.x, circle.y) <= circle.radius * circle.radius;
  }
  const t = clamp(
    ((circle.x - segment.x1) * dx + (circle.y - segment.y1) * dy) / lenSq,
    0,
    1,
  );
  const closestX = segment.x1 + dx * t;
  const closestY = segment.y1 + dy * t;
  return distanceSq(closestX, closestY, circle.x, circle.y) <= circle.radius * circle.radius;
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const c = clamp(t, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + overshoot * Math.pow(c - 1, 2);
}

export function easeOutBounce(t: number): number {
  let x = clamp(t, 0, 1);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  }
  if (x < 2 / d1) {
    x -= 1.5 / d1;
    return n1 * x * x + 0.75;
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1;
    return n1 * x * x + 0.9375;
  }
  x -= 2.625 / d1;
  return n1 * x * x + 0.984375;
}
