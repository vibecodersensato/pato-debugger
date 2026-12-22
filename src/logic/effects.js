export const PARTICLE_CAP_NORMAL = 600;
export const PARTICLE_CAP_REDUCED = 200;
export const CHAIN_SLOWMO_DURATION = 0.6;
export const CHAIN_SLOWMO_SCALE = 0.38;
export const SHAKE_DURATION = 0.26;
export const SHAKE_MAX_PX = 6;
export const BIG_CHAIN_MIN_CAPS = 2;
export const BIG_CHAIN_MIN_HITS = 3;

function createEmptySlot() {
  return {
    active: false,
    kind: 'spark',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.4,
    size: 3,
    rot: 0,
    vrot: 0,
  };
}

export function createParticlePool(maxCapacity = PARTICLE_CAP_NORMAL, rng = Math.random) {
  const capacity = Math.max(0, Math.floor(maxCapacity));
  const slots = Array.from({ length: capacity }, createEmptySlot);
  let activeCap = capacity;
  let activeCount = 0;

  function findFreeSlot() {
    if (activeCap <= 0 || activeCount >= activeCap) return null;
    for (let i = 0; i < activeCap; i++) {
      if (!slots[i].active) return slots[i];
    }
    return null;
  }

  function spawn(kind, x, y, opts = {}) {
    const slot = findFreeSlot();
    if (!slot) return false;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.z = opts.z ?? 0.25;
    slot.vx = opts.vx ?? 0;
    slot.vy = opts.vy ?? 0;
    slot.vz = opts.vz ?? 1.5;
    slot.life = 0;
    slot.maxLife = opts.maxLife ?? 0.45;
    slot.size = opts.size ?? 3.5;
    slot.rot = opts.rot ?? rng() * Math.PI * 2;
    slot.vrot = opts.vrot ?? (rng() - 0.5) * 10;
    activeCount += 1;
    return true;
  }

  function emitBurst(kind, x, y, count, speedRange, lifeRange, sizeRange, vzRange) {
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const spd = speedRange[0] + rng() * (speedRange[1] - speedRange[0]);
      const ok = spawn(kind, x, y, {
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        vz: vzRange[0] + rng() * (vzRange[1] - vzRange[0]),
        maxLife: lifeRange[0] + rng() * (lifeRange[1] - lifeRange[0]),
        size: sizeRange[0] + rng() * (sizeRange[1] - sizeRange[0]),
      });
      if (ok) spawned += 1;
    }
    return spawned;
  }

  function setActiveCap(cap) {
    const nextCap = Math.max(0, Math.min(capacity, Math.floor(cap)));
    activeCap = nextCap;
    if (activeCount > activeCap) {
      let remaining = activeCount;
      for (let i = capacity - 1; i >= 0 && remaining > activeCap; i--) {
        if (slots[i].active) {
          slots[i].active = false;
          remaining -= 1;
        }
      }
      activeCount = remaining;
    }
  }

  function emitImpact(x, y, speed = 4, hitType = 'border', density = 1) {
    if (density <= 0 || activeCap <= 0) return 0;
    const strength = Math.max(0.2, Math.min(1, speed / 12));
    const scale = strength * Math.max(0, density);

    const sparkCount = Math.max(1, Math.round(12 * scale));
    const featherCount = Math.max(1, Math.round(5 * scale));
    const isMetallic =
      hitType === 'heatsink' ||
      hitType === 'key' ||
      hitType === 'fan' ||
      hitType === 'capacitor' ||
      hitType === 'border';
    const boltCount = isMetallic ? Math.max(1, Math.round(4 * scale)) : 0;

    let total = 0;
    total += emitBurst('spark', x, y, sparkCount, [1.5, 4.5 * strength + 1], [0.22, 0.42], [2.2, 3.8], [1.4, 3.6]);
    total += emitBurst('feather', x, y, featherCount, [0.6, 2.2 * strength + 0.6], [0.45, 0.85], [3.5, 5.2], [1.8, 3.2]);
    if (boltCount > 0) {
      total += emitBurst('bolt', x, y, boltCount, [1.0, 3.2 * strength + 0.8], [0.35, 0.65], [2.8, 4.2], [2.2, 4.2]);
    }
    return total;
  }

  function emitExplosion(x, y, density = 1) {
    if (density <= 0 || activeCap <= 0) return 0;
    const d = Math.max(0, density);
    let total = 0;
    total += emitBurst('spark', x, y, Math.max(2, Math.round(24 * d)), [2.5, 7.2], [0.28, 0.55], [2.5, 4.5], [2.0, 5.0]);
    total += emitBurst('smoke', x, y, Math.max(2, Math.round(14 * d)), [0.5, 2.4], [0.45, 0.85], [6.5, 12.0], [1.2, 2.6]);
    total += emitBurst('bolt', x, y, Math.max(1, Math.round(8 * d)), [1.6, 4.6], [0.4, 0.72], [3.0, 4.5], [2.8, 5.2]);
    return total;
  }

  function emitBugEliminated(x, y, density = 1) {
    if (density <= 0 || activeCap <= 0) return 0;
    const d = Math.max(0, density);
    let total = 0;
    total += emitBurst('smoke', x, y, Math.max(2, Math.round(10 * d)), [0.4, 2.0], [0.4, 0.75], [5.5, 10.5], [1.0, 2.4]);
    total += emitBurst('spark', x, y, Math.max(1, Math.round(10 * d)), [1.5, 4.5], [0.24, 0.46], [2.2, 3.8], [1.6, 3.8]);
    total += emitBurst('bolt', x, y, Math.max(1, Math.round(4 * d)), [1.2, 3.2], [0.35, 0.6], [2.6, 3.8], [2.0, 4.0]);
    return total;
  }

  function step(dt) {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    for (let i = 0; i < capacity; i++) {
      const p = slots[i];
      if (!p.active) continue;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        activeCount -= 1;
        continue;
      }

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot += p.vrot * safeDt;

      if (p.kind === 'smoke') {
        p.z += p.vz * safeDt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      } else if (p.kind === 'feather') {
        p.vz -= 2.6 * safeDt;
        p.z = Math.max(0, p.z + p.vz * safeDt);
        p.vx *= 0.95;
        p.vy *= 0.95;
      } else {
        p.vz -= 9.5 * safeDt;
        p.z = Math.max(0, p.z + p.vz * safeDt);
        p.vx *= 0.97;
        p.vy *= 0.97;
      }
    }
  }

  function forEachActive(fn) {
    for (let i = 0; i < capacity; i++) {
      if (slots[i].active) fn(slots[i]);
    }
  }

  function clear() {
    for (let i = 0; i < capacity; i++) {
      slots[i].active = false;
    }
    activeCount = 0;
  }

  return {
    get capacity() {
      return capacity;
    },
    get activeCap() {
      return activeCap;
    },
    get activeCount() {
      return activeCount;
    },
    setActiveCap,
    emitImpact,
    emitExplosion,
    emitBugEliminated,
    step,
    forEachActive,
    clear,
  };
}

export function createCameraEffects({ reducedMotion = false } = {}) {
  let slowmoTimer = 0;
  let shakeTimer = 0;
  let shakePhase = 0;
  let isReducedMotion = Boolean(reducedMotion);

  function setReducedMotion(value) {
    isReducedMotion = Boolean(value);
    if (isReducedMotion) {
      slowmoTimer = 0;
      shakeTimer = 0;
    }
  }

  function triggerChain(chainCapacitors = 0, chainHits = 0) {
    if (isReducedMotion) return false;
    if (chainCapacitors >= BIG_CHAIN_MIN_CAPS || chainHits >= BIG_CHAIN_MIN_HITS) {
      slowmoTimer = CHAIN_SLOWMO_DURATION;
      shakeTimer = SHAKE_DURATION;
      return true;
    }
    return false;
  }

  function step(dt) {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    if (slowmoTimer > 0) {
      slowmoTimer = Math.max(0, slowmoTimer - safeDt);
    }
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - safeDt);
      shakePhase += safeDt * 42;
    }
  }

  function getTimeScale() {
    if (slowmoTimer <= 0 || isReducedMotion) return 1;
    const progress = 1 - slowmoTimer / CHAIN_SLOWMO_DURATION;
    const easeOut = 1 - Math.pow(1 - progress, 3);
    return CHAIN_SLOWMO_SCALE + (1 - CHAIN_SLOWMO_SCALE) * easeOut;
  }

  function getShakeOffset() {
    if (shakeTimer <= 0 || isReducedMotion) return { x: 0, y: 0 };
    const intensity = (shakeTimer / SHAKE_DURATION) * SHAKE_MAX_PX;
    return {
      x: Math.sin(shakePhase) * intensity,
      y: Math.cos(shakePhase * 1.3) * intensity * 0.7,
    };
  }

  function isActive() {
    return slowmoTimer > 0 || shakeTimer > 0;
  }

  function reset() {
    slowmoTimer = 0;
    shakeTimer = 0;
    shakePhase = 0;
  }

  return {
    setReducedMotion,
    triggerChain,
    step,
    getTimeScale,
    getShakeOffset,
    isActive,
    reset,
  };
}
