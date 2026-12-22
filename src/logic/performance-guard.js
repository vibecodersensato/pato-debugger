import { PARTICLE_CAP_NORMAL, PARTICLE_CAP_REDUCED } from './effects.js';

export const DENSITY_NORMAL = 1;
export const DENSITY_REDUCED = 0.35;

export function createPerformanceGuard({
  windowSize = 20,
  minSamples = 8,
  slowFrameMs = 40,
  slowAvgMs = 38,
  minSlowFrames = 5,
  smoothFrameMs = 24,
  recoverSmoothFrames = 90,
} = {}) {
  const samples = [];
  let mode = 'normal';
  let smoothStreak = 0;

  function recordFrame(deltaMs, hasActiveEffects = true) {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
      return mode;
    }

    if (mode === 'normal') {
      if (!hasActiveEffects) return mode;
      samples.push(deltaMs);
      if (samples.length > windowSize) {
        samples.shift();
      }
      if (samples.length >= minSamples) {
        let sum = 0;
        let slowCount = 0;
        for (const ms of samples) {
          sum += ms;
          if (ms >= slowFrameMs) slowCount += 1;
        }
        const avg = sum / samples.length;
        if (avg >= slowAvgMs || slowCount >= minSlowFrames) {
          mode = 'reduced';
          samples.length = 0;
          smoothStreak = 0;
        }
      }
    } else if (deltaMs <= smoothFrameMs) {
      smoothStreak += 1;
      if (smoothStreak >= recoverSmoothFrames) {
        mode = 'normal';
        smoothStreak = 0;
        samples.length = 0;
      }
    } else {
      smoothStreak = 0;
    }

    return mode;
  }

  function reset() {
    samples.length = 0;
    mode = 'normal';
    smoothStreak = 0;
  }

  return {
    get mode() {
      return mode;
    },
    get maxParticles() {
      return mode === 'reduced' ? PARTICLE_CAP_REDUCED : PARTICLE_CAP_NORMAL;
    },
    get densityScale() {
      return mode === 'reduced' ? DENSITY_REDUCED : DENSITY_NORMAL;
    },
    recordFrame,
    reset,
  };
}
