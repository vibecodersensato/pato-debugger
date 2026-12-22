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

export function raycastFirstHit(origin, angle, cols, rows, heatsinks = [], maxDistance = 24) {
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

  // Board inner walls (distance to center of duck)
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

  for (const hs of heatsinks) {
    const hit = rayIntersectAabb(
      origin.x,
      origin.y,
      dx,
      dy,
      hs.x - DUCK_RADIUS,
      hs.y - DUCK_RADIUS,
      hs.x + hs.w + DUCK_RADIUS,
      hs.y + hs.h + DUCK_RADIUS
    );
    if (hit) {
      candidates.push({ ...hit, hitType: 'heatsink' });
    }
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
