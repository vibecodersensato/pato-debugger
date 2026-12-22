export const FORCE_LEVELS = 20;
export const MAX_LAUNCH_SPEED = 12;
export const DUCK_RADIUS = 0.34;
export const MIN_PULL_DISTANCE = 0.32;
export const DEFAULT_MAX_PULL = 3.2;

export function clampForceLevel(level) {
  return Math.max(1, Math.min(FORCE_LEVELS, Math.round(level)));
}

export function speedForForceLevel(level) {
  const clamped = clampForceLevel(level);
  return (clamped / FORCE_LEVELS) * MAX_LAUNCH_SPEED;
}

export function normalizeAngle(angle) {
  let a = angle;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

export function computeAimFromPull(pullX, pullY, maxPull = DEFAULT_MAX_PULL) {
  const dist = Math.hypot(pullX, pullY);
  if (dist < MIN_PULL_DISTANCE) {
    return {
      valid: false,
      forceLevel: 0,
      speed: 0,
      angle: 0,
    };
  }

  const ratio = Math.min(1, dist / maxPull);
  const forceLevel = clampForceLevel(Math.ceil(ratio * FORCE_LEVELS));
  const angle = Math.atan2(-pullY, -pullX);

  return {
    valid: true,
    forceLevel,
    speed: speedForForceLevel(forceLevel),
    angle,
  };
}

export function adjustAimByKeyboard(current, { angleStep = 0, forceStep = 0, fine = false } = {}) {
  const angleMultiplier = fine ? 0.25 : 1;
  const angle = normalizeAngle(current.angle + angleStep * angleMultiplier);
  const forceLevel = clampForceLevel(current.forceLevel + forceStep);

  return {
    valid: true,
    angle,
    forceLevel,
    speed: speedForForceLevel(forceLevel),
  };
}

function rayIntersectAabb(ox, oy, dx, dy, minX, minY, maxX, maxY) {
  let tMin = 0;
  let tMax = Infinity;
  let normalX = 0;
  let normalY = 0;

  if (Math.abs(dx) < 1e-9) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ox) * invD;
    let t2 = (maxX - ox) * invD;
    let nx = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      nx = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      normalX = nx;
      normalY = 0;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-9) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (minY - oy) * invD;
    let t2 = (maxY - oy) * invD;
    let ny = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      ny = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      normalX = 0;
      normalY = ny;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMin <= 1e-6) return null;
  return { t: tMin, normalX, normalY };
}

function rayIntersectCircle(ox, oy, dx, dy, cx, cy, radius) {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t = (-b - sqrtDisc) / 2;
  if (t <= 1e-6) return null;

  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const len = Math.hypot(hx - cx, hy - cy) || 1;
  return {
    t,
    normalX: (hx - cx) / len,
    normalY: (hy - cy) / len,
  };
}

export function raycastFirstHit(origin, angle, cols, rows, obstacles = [], maxDistance = 24) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = {
    x: origin.x + dx * maxDistance,
    y: origin.y + dy * maxDistance,
    distance: maxDistance,
    normalX: 0,
    normalY: 0,
    hitType: 'none',
  };

  const obs = Array.isArray(obstacles) ? { heatsinks: obstacles } : obstacles ?? {};
  const heatsinks = obs.heatsinks ?? [];
  const keys = obs.keys ?? [];
  const fans = obs.fans ?? [];
  const capacitors = obs.capacitors ?? [];
  const entities = obs.entities ?? [];

  const candidates = [];
  if (dx < -1e-9) {
    const t = (DUCK_RADIUS - origin.x) / dx;
    if (t > 1e-6) candidates.push({ t, normalX: 1, normalY: 0, hitType: 'border' });
  } else if (dx > 1e-9) {
    const t = (cols - DUCK_RADIUS - origin.x) / dx;
    if (t > 1e-6) candidates.push({ t, normalX: -1, normalY: 0, hitType: 'border' });
  }
  if (dy < -1e-9) {
    const t = (DUCK_RADIUS - origin.y) / dy;
    if (t > 1e-6) candidates.push({ t, normalX: 0, normalY: 1, hitType: 'border' });
  } else if (dy > 1e-9) {
    const t = (rows - DUCK_RADIUS - origin.y) / dy;
    if (t > 1e-6) candidates.push({ t, normalX: 0, normalY: -1, hitType: 'border' });
  }

  const pushBoxes = (boxes, hitType) => {
    for (const box of boxes) {
      const hit = rayIntersectAabb(
        origin.x,
        origin.y,
        dx,
        dy,
        box.x - DUCK_RADIUS,
        box.y - DUCK_RADIUS,
        box.x + (box.w ?? 1) + DUCK_RADIUS,
        box.y + (box.h ?? 1) + DUCK_RADIUS
      );
      if (hit) candidates.push({ ...hit, hitType });
    }
  };

  pushBoxes(heatsinks, 'heatsink');
  pushBoxes(keys, 'key');
  pushBoxes(fans, 'fan');

  for (const cap of capacitors) {
    if (cap.intact === false) continue;
    const cx = cap.cx ?? cap.x + 0.5;
    const cy = cap.cy ?? cap.y + 0.5;
    const r = (cap.radius ?? 0.42) + DUCK_RADIUS;
    const hit = rayIntersectCircle(origin.x, origin.y, dx, dy, cx, cy, r);
    if (hit) candidates.push({ ...hit, hitType: 'capacitor' });
  }

  for (const ent of entities) {
    if (ent.alive === false) continue;
    if (ent.type === 'intermittent' && ent.visible === false) continue;
    const r = (ent.radius ?? 0.38) + DUCK_RADIUS;
    const hit = rayIntersectCircle(origin.x, origin.y, dx, dy, ent.x, ent.y, r);
    if (hit) candidates.push({ ...hit, hitType: ent.type });
  }

  for (const c of candidates) {
    if (c.t > 1e-6 && c.t < best.distance) {
      best = {
        x: origin.x + dx * c.t,
        y: origin.y + dy * c.t,
        distance: c.t,
        normalX: c.normalX,
        normalY: c.normalY,
        hitType: c.hitType,
      };
    }
  }

  return best;
}
