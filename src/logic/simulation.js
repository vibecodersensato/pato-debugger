import { DUCK_RADIUS, clampForceLevel, speedForForceLevel } from './aim.js';

export const FIXED_DT = 1 / 60;
export const STOP_SPEED = 0.2;
export const MAX_FLIGHT_SECONDS = 10;
export const FRICTION_RATE = Math.log(60) / 6.8;
export const BOUNCE_RESTITUTION = 0.82;

export function createSimulation(board) {
  return {
    board,
    ducksRemaining: board.ducksMax ?? 5,
    phase: 'aiming', // 'aiming' | 'flying' | 'empty'
    duck: {
      x: board.usbPort.x,
      y: board.usbPort.y,
      vx: 0,
      vy: 0,
      radius: DUCK_RADIUS,
    },
    flightTime: 0,
    lastAim: null,
    bounces: 0,
    accumulator: 0,
  };
}

export function resetSimulation(sim, nextBoard = sim.board) {
  sim.board = nextBoard;
  sim.ducksRemaining = nextBoard.ducksMax ?? 5;
  sim.phase = 'aiming';
  sim.duck.x = nextBoard.usbPort.x;
  sim.duck.y = nextBoard.usbPort.y;
  sim.duck.vx = 0;
  sim.duck.vy = 0;
  sim.flightTime = 0;
  sim.lastAim = null;
  sim.bounces = 0;
  sim.accumulator = 0;
  return sim;
}

export function launchDuck(sim, angle, forceLevel) {
  if (sim.phase !== 'aiming' || sim.ducksRemaining <= 0) {
    return false;
  }

  const level = clampForceLevel(forceLevel);
  const speed = speedForForceLevel(level);

  sim.duck.x = sim.board.usbPort.x;
  sim.duck.y = sim.board.usbPort.y;
  sim.duck.vx = Math.cos(angle) * speed;
  sim.duck.vy = Math.sin(angle) * speed;
  sim.flightTime = 0;
  sim.bounces = 0;
  sim.accumulator = 0;
  sim.phase = 'flying';
  sim.ducksRemaining -= 1;
  sim.lastAim = { angle, forceLevel: level, speed };

  return true;
}

function finishFlight(sim) {
  sim.duck.vx = 0;
  sim.duck.vy = 0;
  sim.duck.x = sim.board.usbPort.x;
  sim.duck.y = sim.board.usbPort.y;
  sim.flightTime = 0;
  sim.phase = sim.ducksRemaining > 0 ? 'aiming' : 'empty';
}

function resolveBorderCollisions(duck, cols, rows, events) {
  const r = duck.radius;
  if (duck.x - r < 0) {
    duck.x = r;
    if (duck.vx < 0) {
      duck.vx = -duck.vx * BOUNCE_RESTITUTION;
      duck.vy *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
    }
  } else if (duck.x + r > cols) {
    duck.x = cols - r;
    if (duck.vx > 0) {
      duck.vx = -duck.vx * BOUNCE_RESTITUTION;
      duck.vy *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
    }
  }

  if (duck.y - r < 0) {
    duck.y = r;
    if (duck.vy < 0) {
      duck.vy = -duck.vy * BOUNCE_RESTITUTION;
      duck.vx *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
    }
  } else if (duck.y + r > rows) {
    duck.y = rows - r;
    if (duck.vy > 0) {
      duck.vy = -duck.vy * BOUNCE_RESTITUTION;
      duck.vx *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
    }
  }
}

function resolveHeatsinkCollisions(duck, heatsinks, events) {
  const r = duck.radius;
  for (const hs of heatsinks) {
    const closestX = Math.max(hs.x, Math.min(duck.x, hs.x + hs.w));
    const closestY = Math.max(hs.y, Math.min(duck.y, hs.y + hs.h));
    const dx = duck.x - closestX;
    const dy = duck.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < r * r) {
      let nx = 0;
      let ny = 0;
      let overlap = 0;

      if (distSq > 1e-10) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        ny = dy / dist;
        overlap = r - dist;
      } else {
        const left = Math.abs(duck.x - hs.x);
        const right = Math.abs(hs.x + hs.w - duck.x);
        const top = Math.abs(duck.y - hs.y);
        const bottom = Math.abs(hs.y + hs.h - duck.y);
        const minSide = Math.min(left, right, top, bottom);
        if (minSide === left) {
          nx = -1;
          overlap = left + r;
        } else if (minSide === right) {
          nx = 1;
          overlap = right + r;
        } else if (minSide === top) {
          ny = -1;
          overlap = top + r;
        } else {
          ny = 1;
          overlap = bottom + r;
        }
      }

      duck.x += nx * overlap;
      duck.y += ny * overlap;

      const vn = duck.vx * nx + duck.vy * ny;
      if (vn < 0) {
        duck.vx = (duck.vx - 2 * vn * nx) * BOUNCE_RESTITUTION;
        duck.vy = (duck.vy - 2 * vn * ny) * BOUNCE_RESTITUTION;
        events.bounced = true;
        events.hitType = 'heatsink';
      }
    }
  }
}

export function stepFixed(sim, dt = FIXED_DT) {
  const events = { bounced: false, hitType: null, ended: false, reason: null };
  if (sim.phase !== 'flying') {
    return events;
  }

  sim.flightTime += dt;
  const speed = Math.hypot(sim.duck.vx, sim.duck.vy);
  const substeps = Math.max(1, Math.ceil((speed * dt) / (sim.duck.radius * 0.4)));
  const subDt = dt / substeps;
  const damping = Math.exp(-FRICTION_RATE * subDt);

  for (let i = 0; i < substeps; i++) {
    sim.duck.x += sim.duck.vx * subDt;
    sim.duck.y += sim.duck.vy * subDt;

    resolveBorderCollisions(sim.duck, sim.board.cols, sim.board.rows, events);
    resolveHeatsinkCollisions(sim.duck, sim.board.heatsinks ?? [], events);

    sim.duck.vx *= damping;
    sim.duck.vy *= damping;
  }

  if (events.bounced) {
    sim.bounces += 1;
  }

  const nextSpeed = Math.hypot(sim.duck.vx, sim.duck.vy);
  if (nextSpeed < STOP_SPEED) {
    finishFlight(sim);
    events.ended = true;
    events.reason = 'stopped';
  } else if (sim.flightTime >= MAX_FLIGHT_SECONDS) {
    finishFlight(sim);
    events.ended = true;
    events.reason = 'timeout';
  }

  return events;
}

export function stepSimulation(sim, deltaSeconds) {
  sim.accumulator += Math.min(0.1, Math.max(0, deltaSeconds));
  const summary = { bounces: 0, ended: false, reason: null };

  while (sim.accumulator >= FIXED_DT) {
    sim.accumulator -= FIXED_DT;
    const ev = stepFixed(sim, FIXED_DT);
    if (ev.bounced) summary.bounces += 1;
    if (ev.ended) {
      summary.ended = true;
      summary.reason = ev.reason;
      break;
    }
  }

  return summary;
}
