import { DUCK_RADIUS, clampForceLevel, speedForForceLevel } from './aim.js';
import { applyLaunchScore, computeBoardResult, computeLaunchScore } from './scoring.js';

export const FIXED_DT = 1 / 60;
export const STOP_SPEED = 0.2;
export const MAX_FLIGHT_SECONDS = 10;
export const FRICTION_RATE = Math.log(60) / 6.8;
export const BOUNCE_RESTITUTION = 0.82;

export const CAPACITOR_MIN_SPEED = 6;
export const CAPACITOR_RADIUS = 0.42;
export const EXPLOSION_RADIUS = 2;
export const KEY_BOUNCE_SPEED = 10;
export const FAN_RANGE = 3;
export const FAN_ACCEL = 18;
export const PASTE_EXTRA_FRICTION_RATE = FRICTION_RATE * 4.5;

export const BUG_MIN_HIT_SPEED = 1.5;
export const ENTITY_RADIUS = 0.38;
export const INTERMITTENT_PERIOD = 2;
export const HIT_COOLDOWN_SECONDS = 0.12;

export const FAN_DIR_VECTORS = {
  N: { x: 0, y: -1 },
  S: { x: 0, y: 1 },
  E: { x: 1, y: 0 },
  W: { x: -1, y: 0 },
};

export function isBugType(type) {
  return type === 'common' || type === 'stubborn' || type === 'intermittent';
}

function buildCapacitors(list = []) {
  return list.map((c, idx) => ({
    id: c.id ?? `cap-${idx}`,
    x: c.x,
    y: c.y,
    cx: c.x + 0.5,
    cy: c.y + 0.5,
    radius: c.radius ?? CAPACITOR_RADIUS,
    intact: true,
  }));
}

function buildKeys(list = []) {
  return list.map((k, idx) => ({
    id: k.id ?? `key-${idx}`,
    x: k.x,
    y: k.y,
    w: k.w ?? 1,
    h: k.h ?? 1,
  }));
}

function buildFans(list = []) {
  return list.map((f, idx) => ({
    id: f.id ?? `fan-${idx}`,
    x: f.x,
    y: f.y,
    w: 1,
    h: 1,
    dir: FAN_DIR_VECTORS[f.dir] ? f.dir : 'E',
  }));
}

function buildThermalPastes(list = []) {
  return list.map((p) => ({
    x: p.x,
    y: p.y,
    w: p.w ?? 1,
    h: p.h ?? 1,
  }));
}

function buildEntities(list = []) {
  return list.map((e, idx) => {
    const type = e.type ?? 'common';
    const maxHp = type === 'stubborn' ? 2 : type === 'feature' ? Infinity : 1;
    const startsVisible = e.startsVisible !== false;
    return {
      id: e.id ?? `ent-${idx}`,
      type,
      x: e.x,
      y: e.y,
      radius: e.radius ?? ENTITY_RADIUS,
      hp: maxHp,
      maxHp,
      alive: true,
      damaged: false,
      startsVisible,
      visible: type === 'intermittent' ? startsVisible : true,
      hitCooldown: 0,
    };
  });
}

export function countRemainingBugs(sim) {
  let count = 0;
  for (const e of sim.entities) {
    if (e.alive && isBugType(e.type)) {
      count += 1;
    }
  }
  return count;
}

export function getFanAirflowRect(fan) {
  if (fan.dir === 'E') {
    return { x: fan.x + 1, y: fan.y, w: FAN_RANGE, h: 1 };
  }
  if (fan.dir === 'W') {
    return { x: fan.x - FAN_RANGE, y: fan.y, w: FAN_RANGE, h: 1 };
  }
  if (fan.dir === 'S') {
    return { x: fan.x, y: fan.y + 1, w: 1, h: FAN_RANGE };
  }
  return { x: fan.x, y: fan.y - FAN_RANGE, w: 1, h: FAN_RANGE };
}

function isPointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function updateIntermittentVisibility(sim) {
  for (const e of sim.entities) {
    if (!e.alive || e.type !== 'intermittent') continue;
    if (sim.phase === 'flying') {
      const phaseIdx = Math.floor((sim.flightTime + 1e-9) / INTERMITTENT_PERIOD);
      e.visible = e.startsVisible ? phaseIdx % 2 === 0 : phaseIdx % 2 === 1;
    } else {
      e.visible = e.startsVisible;
    }
  }
}

export function createSimulation(board) {
  return {
    board,
    ducksRemaining: board.ducksMax ?? 5,
    phase: 'aiming', // 'aiming' | 'flying' | 'won' | 'lost' | 'empty'
    duck: {
      x: board.usbPort.x,
      y: board.usbPort.y,
      vx: 0,
      vy: 0,
      radius: DUCK_RADIUS,
    },
    capacitors: buildCapacitors(board.capacitors),
    keys: buildKeys(board.keys),
    fans: buildFans(board.fans),
    thermalPastes: buildThermalPastes(board.thermalPastes),
    entities: buildEntities(board.entities),
    score: 0,
    launchStats: {
      capacitorsExploded: 0,
      bugsEliminated: 0,
      featureHit: false,
    },
    lastLaunchSummary: null,
    boardResult: null,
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
  sim.capacitors = buildCapacitors(nextBoard.capacitors);
  sim.keys = buildKeys(nextBoard.keys);
  sim.fans = buildFans(nextBoard.fans);
  sim.thermalPastes = buildThermalPastes(nextBoard.thermalPastes);
  sim.entities = buildEntities(nextBoard.entities);
  sim.score = 0;
  sim.launchStats = {
    capacitorsExploded: 0,
    bugsEliminated: 0,
    featureHit: false,
  };
  sim.lastLaunchSummary = null;
  sim.boardResult = null;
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
  sim.launchStats = {
    capacitorsExploded: 0,
    bugsEliminated: 0,
    featureHit: false,
  };
  for (const e of sim.entities) {
    e.hitCooldown = 0;
  }
  sim.flightTime = 0;
  sim.bounces = 0;
  sim.accumulator = 0;
  sim.phase = 'flying';
  sim.ducksRemaining -= 1;
  sim.lastAim = { angle, forceLevel: level, speed };
  updateIntermittentVisibility(sim);

  return true;
}

function finishFlight(sim) {
  sim.duck.vx = 0;
  sim.duck.vy = 0;
  sim.duck.x = sim.board.usbPort.x;
  sim.duck.y = sim.board.usbPort.y;
  sim.flightTime = 0;

  sim.lastLaunchSummary = computeLaunchScore(sim.launchStats);
  sim.score = applyLaunchScore(sim.score, sim.launchStats);

  const hadBugs = sim.entities.some((e) => isBugType(e.type));
  const remainingBugs = countRemainingBugs(sim);

  if (hadBugs && remainingBugs === 0) {
    sim.phase = 'won';
    sim.boardResult = computeBoardResult({
      mode: sim.board.mode ?? 'campaign',
      accumulatedScore: sim.score,
      ducksMax: sim.board.ducksMax ?? 5,
      ducksRemaining: sim.ducksRemaining,
      goals: sim.board.goals ?? {},
      cleared: true,
    });
  } else if (sim.ducksRemaining === 0) {
    if (hadBugs) {
      sim.phase = 'lost';
      sim.boardResult = computeBoardResult({
        mode: sim.board.mode ?? 'campaign',
        accumulatedScore: sim.score,
        ducksMax: sim.board.ducksMax ?? 5,
        ducksRemaining: 0,
        goals: sim.board.goals ?? {},
        cleared: false,
      });
    } else {
      sim.phase = 'empty';
    }
  } else {
    sim.phase = 'aiming';
  }

  updateIntermittentVisibility(sim);
}

function resolveBorderCollisions(duck, cols, rows, events) {
  const r = duck.radius;
  const speed = Math.hypot(duck.vx, duck.vy);
  if (duck.x - r < 0) {
    duck.x = r;
    if (duck.vx < 0) {
      duck.vx = -duck.vx * BOUNCE_RESTITUTION;
      duck.vy *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
      events.impacts.push({ x: duck.x, y: duck.y, speed, hitType: 'border' });
    }
  } else if (duck.x + r > cols) {
    duck.x = cols - r;
    if (duck.vx > 0) {
      duck.vx = -duck.vx * BOUNCE_RESTITUTION;
      duck.vy *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
      events.impacts.push({ x: duck.x, y: duck.y, speed, hitType: 'border' });
    }
  }

  if (duck.y - r < 0) {
    duck.y = r;
    if (duck.vy < 0) {
      duck.vy = -duck.vy * BOUNCE_RESTITUTION;
      duck.vx *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
      events.impacts.push({ x: duck.x, y: duck.y, speed, hitType: 'border' });
    }
  } else if (duck.y + r > rows) {
    duck.y = rows - r;
    if (duck.vy > 0) {
      duck.vy = -duck.vy * BOUNCE_RESTITUTION;
      duck.vx *= BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = 'border';
      events.impacts.push({ x: duck.x, y: duck.y, speed, hitType: 'border' });
    }
  }
}

function resolveBoxCollision(duck, box) {
  const r = duck.radius;
  const closestX = Math.max(box.x, Math.min(duck.x, box.x + box.w));
  const closestY = Math.max(box.y, Math.min(duck.y, box.y + box.h));
  const dx = duck.x - closestX;
  const dy = duck.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) {
    return null;
  }

  let nx = 0;
  let ny = 0;
  let overlap = 0;

  if (distSq > 1e-10) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    overlap = r - dist;
  } else {
    const left = Math.abs(duck.x - box.x);
    const right = Math.abs(box.x + box.w - duck.x);
    const top = Math.abs(duck.y - box.y);
    const bottom = Math.abs(box.y + box.h - duck.y);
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
  return { nx, ny };
}

function resolveSolidBoxCollisions(duck, boxes, hitType, events) {
  for (const box of boxes) {
    const contact = resolveBoxCollision(duck, box);
    if (!contact) continue;
    const { nx, ny } = contact;
    const vn = duck.vx * nx + duck.vy * ny;
    if (vn < 0) {
      const speed = Math.hypot(duck.vx, duck.vy);
      duck.vx = (duck.vx - 2 * vn * nx) * BOUNCE_RESTITUTION;
      duck.vy = (duck.vy - 2 * vn * ny) * BOUNCE_RESTITUTION;
      events.bounced = true;
      events.hitType = hitType;
      events.impacts.push({ x: duck.x, y: duck.y, speed, hitType });
    }
  }
}

function resolveKeyCollisions(duck, keys, events) {
  for (const key of keys) {
    const contact = resolveBoxCollision(duck, key);
    if (!contact) continue;
    const { nx, ny } = contact;
    const vn = duck.vx * nx + duck.vy * ny;
    let rx = duck.vx;
    let ry = duck.vy;
    if (vn < 0) {
      rx = duck.vx - 2 * vn * nx;
      ry = duck.vy - 2 * vn * ny;
    } else {
      rx = nx;
      ry = ny;
    }
    const rLen = Math.hypot(rx, ry);
    if (rLen > 1e-6) {
      duck.vx = (rx / rLen) * KEY_BOUNCE_SPEED;
      duck.vy = (ry / rLen) * KEY_BOUNCE_SPEED;
    } else {
      duck.vx = nx * KEY_BOUNCE_SPEED;
      duck.vy = ny * KEY_BOUNCE_SPEED;
    }
    events.bounced = true;
    events.hitType = 'key';
    events.impacts.push({ x: duck.x, y: duck.y, speed: KEY_BOUNCE_SPEED, hitType: 'key' });
  }
}

function applyHitToEntity(sim, ent, events) {
  if (!ent.alive) return;
  if (ent.type === 'feature') {
    sim.launchStats.featureHit = true;
    events.featureHit = true;
    return;
  }

  ent.hp -= 1;
  if (ent.hp <= 0) {
    ent.alive = false;
    sim.launchStats.bugsEliminated += 1;
    events.bugsEliminated += 1;
    events.eliminations.push({ x: ent.x, y: ent.y, type: ent.type });
  } else {
    ent.damaged = true;
    events.bugsDamaged += 1;
  }
}

function triggerExplosionChain(sim, firstCap, events) {
  const queue = [];
  firstCap.intact = false;
  queue.push(firstCap);

  while (queue.length > 0) {
    const cap = queue.shift();
    sim.launchStats.capacitorsExploded += 1;
    events.explosions.push({
      id: cap.id,
      x: cap.cx,
      y: cap.cy,
      radius: EXPLOSION_RADIUS,
    });

    for (const ent of sim.entities) {
      if (!ent.alive) continue;
      const dist = Math.hypot(ent.x - cap.cx, ent.y - cap.cy);
      if (dist <= EXPLOSION_RADIUS + 1e-6) {
        applyHitToEntity(sim, ent, events);
      }
    }

    for (const other of sim.capacitors) {
      if (!other.intact) continue;
      const dist = Math.hypot(other.cx - cap.cx, other.cy - cap.cy);
      if (dist <= EXPLOSION_RADIUS + 1e-6) {
        other.intact = false;
        queue.push(other);
      }
    }
  }
}

function resolveCapacitorCollisions(sim, events) {
  const duck = sim.duck;
  for (const cap of sim.capacitors) {
    if (!cap.intact) continue;
    const dx = duck.x - cap.cx;
    const dy = duck.y - cap.cy;
    const minDist = duck.radius + cap.radius;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDist * minDist) {
      const impactSpeed = Math.hypot(duck.vx, duck.vy);
      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-6 ? dx / dist : 1;
      const ny = dist > 1e-6 ? dy / dist : 0;
      const overlap = minDist - dist;

      duck.x += nx * overlap;
      duck.y += ny * overlap;

      const vn = duck.vx * nx + duck.vy * ny;
      if (vn < 0) {
        duck.vx = (duck.vx - 2 * vn * nx) * BOUNCE_RESTITUTION;
        duck.vy = (duck.vy - 2 * vn * ny) * BOUNCE_RESTITUTION;
      }

      events.bounced = true;
      if (impactSpeed >= CAPACITOR_MIN_SPEED - 1e-6) {
        events.hitType = 'capacitor-explode';
        triggerExplosionChain(sim, cap, events);
      } else {
        events.hitType = 'capacitor';
        events.impacts.push({ x: duck.x, y: duck.y, speed: impactSpeed, hitType: 'capacitor' });
      }
    }
  }
}

function resolveEntityCollisions(sim, events) {
  const duck = sim.duck;
  for (const ent of sim.entities) {
    if (!ent.alive) continue;
    if (ent.type === 'intermittent' && !ent.visible) continue;

    const dx = duck.x - ent.x;
    const dy = duck.y - ent.y;
    const minDist = duck.radius + ent.radius;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDist * minDist) {
      const impactSpeed = Math.hypot(duck.vx, duck.vy);
      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-6 ? dx / dist : 1;
      const ny = dist > 1e-6 ? dy / dist : 0;
      const overlap = minDist - dist;

      duck.x += nx * overlap;
      duck.y += ny * overlap;

      const vn = duck.vx * nx + duck.vy * ny;
      if (vn < 0) {
        duck.vx = (duck.vx - 2 * vn * nx) * BOUNCE_RESTITUTION;
        duck.vy = (duck.vy - 2 * vn * ny) * BOUNCE_RESTITUTION;
      }

      events.bounced = true;
      events.impacts.push({ x: duck.x, y: duck.y, speed: impactSpeed, hitType: ent.type });
      if (ent.type === 'feature') {
        applyHitToEntity(sim, ent, events);
        events.hitType = 'feature';
      } else if (impactSpeed >= BUG_MIN_HIT_SPEED - 1e-6 && ent.hitCooldown <= 0) {
        ent.hitCooldown = HIT_COOLDOWN_SECONDS;
        applyHitToEntity(sim, ent, events);
        events.hitType = ent.alive ? 'bug-damaged' : 'bug-eliminated';
      } else {
        events.hitType = 'bug-weak';
      }
    }
  }
}

function applyFanForces(duck, fans, subDt) {
  for (const fan of fans) {
    const zone = getFanAirflowRect(fan);
    if (isPointInRect(duck.x, duck.y, zone)) {
      const vec = FAN_DIR_VECTORS[fan.dir];
      duck.vx += vec.x * FAN_ACCEL * subDt;
      duck.vy += vec.y * FAN_ACCEL * subDt;
    }
  }
}

function isOnThermalPaste(duck, pastes) {
  for (const paste of pastes) {
    if (isPointInRect(duck.x, duck.y, paste)) {
      return true;
    }
  }
  return false;
}

export function stepFixed(sim, dt = FIXED_DT) {
  const events = {
    bounced: false,
    hitType: null,
    impacts: [],
    explosions: [],
    eliminations: [],
    bugsEliminated: 0,
    bugsDamaged: 0,
    featureHit: false,
    ended: false,
    reason: null,
  };
  if (sim.phase !== 'flying') {
    return events;
  }

  sim.flightTime += dt;
  updateIntermittentVisibility(sim);

  const speed = Math.hypot(sim.duck.vx, sim.duck.vy);
  const substeps = Math.max(1, Math.ceil((speed * dt) / (sim.duck.radius * 0.4)));
  const subDt = dt / substeps;
  const baseDamping = Math.exp(-FRICTION_RATE * subDt);
  const pasteDamping = Math.exp(-PASTE_EXTRA_FRICTION_RATE * subDt);

  for (let i = 0; i < substeps; i++) {
    for (const ent of sim.entities) {
      if (ent.hitCooldown > 0) {
        ent.hitCooldown = Math.max(0, ent.hitCooldown - subDt);
      }
    }

    applyFanForces(sim.duck, sim.fans, subDt);

    sim.duck.x += sim.duck.vx * subDt;
    sim.duck.y += sim.duck.vy * subDt;

    resolveBorderCollisions(sim.duck, sim.board.cols, sim.board.rows, events);
    resolveSolidBoxCollisions(sim.duck, sim.board.heatsinks ?? [], 'heatsink', events);
    resolveSolidBoxCollisions(sim.duck, sim.fans, 'fan', events);
    resolveKeyCollisions(sim.duck, sim.keys, events);
    resolveCapacitorCollisions(sim, events);
    resolveEntityCollisions(sim, events);

    sim.duck.vx *= baseDamping;
    sim.duck.vy *= baseDamping;

    if (isOnThermalPaste(sim.duck, sim.thermalPastes)) {
      sim.duck.vx *= pasteDamping;
      sim.duck.vy *= pasteDamping;
    }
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
  const summary = {
    bounces: 0,
    impacts: [],
    explosions: [],
    eliminations: [],
    bugsEliminated: 0,
    bugsDamaged: 0,
    featureHit: false,
    ended: false,
    reason: null,
  };

  while (sim.accumulator >= FIXED_DT) {
    sim.accumulator -= FIXED_DT;
    const ev = stepFixed(sim, FIXED_DT);
    if (ev.bounced) summary.bounces += 1;
    if (ev.impacts.length > 0) summary.impacts.push(...ev.impacts);
    if (ev.explosions.length > 0) summary.explosions.push(...ev.explosions);
    if (ev.eliminations.length > 0) summary.eliminations.push(...ev.eliminations);
    summary.bugsEliminated += ev.bugsEliminated;
    summary.bugsDamaged += ev.bugsDamaged;
    if (ev.featureHit) summary.featureHit = true;
    if (ev.ended) {
      summary.ended = true;
      summary.reason = ev.reason;
      break;
    }
  }

  return summary;
}
