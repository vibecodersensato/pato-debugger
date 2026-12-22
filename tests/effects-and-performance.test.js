import { describe, expect, it } from 'vitest';
import {
  CHAIN_SLOWMO_DURATION,
  PARTICLE_CAP_NORMAL,
  PARTICLE_CAP_REDUCED,
  createCameraEffects,
  createParticlePool,
} from '../src/logic/effects.js';
import {
  DENSITY_NORMAL,
  DENSITY_REDUCED,
  createPerformanceGuard,
} from '../src/logic/performance-guard.js';
import {
  FIXED_DT,
  createSimulation,
  launchDuck,
  stepSimulation,
} from '../src/logic/simulation.js';

describe('effects and performance guard', () => {
  it('emite particulas proporcionais a forca da batida respeitando teto do pool', () => {
    const pool = createParticlePool(PARTICLE_CAP_NORMAL, () => 0.5);
    const weakCount = pool.emitImpact(3, 3, 2, 'heatsink', 1);
    pool.clear();
    const strongCount = pool.emitImpact(3, 3, 12, 'heatsink', 1);

    expect(strongCount).toBeGreaterThan(weakCount);

    // Enche alem do teto normal
    for (let i = 0; i < 40; i++) {
      pool.emitExplosion(5, 5, 1);
    }
    expect(pool.activeCount).toBeLessThanOrEqual(PARTICLE_CAP_NORMAL);

    // Reduzir teto para modo leve limita imediatamente
    pool.setActiveCap(PARTICLE_CAP_REDUCED);
    expect(pool.activeCount).toBeLessThanOrEqual(PARTICLE_CAP_REDUCED);
  });

  it('emite fumaca, faiscas e parafusos em estouro de capacitor e eliminacao de bug', () => {
    const pool = createParticlePool(PARTICLE_CAP_NORMAL, () => 0.5);
    pool.emitExplosion(4, 4, 1);
    const kinds = new Set();
    pool.forEachActive((p) => kinds.add(p.kind));

    expect(kinds.has('smoke')).toBe(true);
    expect(kinds.has('spark')).toBe(true);
    expect(kinds.has('bolt')).toBe(true);

    pool.clear();
    pool.emitBugEliminated(6, 5, 1);
    const bugKinds = new Set();
    pool.forEachActive((p) => bugKinds.add(p.kind));
    expect(bugKinds.has('smoke')).toBe(true);
    expect(bugKinds.has('spark')).toBe(true);
    expect(bugKinds.has('bolt')).toBe(true);
  });

  it('dispara tremor breve e camera lenta em grande reacao em cadeia respeitando reduced-motion', () => {
    const cam = createCameraEffects({ reducedMotion: false });
    const triggered = cam.triggerChain(2, 3);
    expect(triggered).toBe(true);
    expect(cam.isActive()).toBe(true);
    expect(cam.getTimeScale()).toBeLessThan(0.6);

    cam.step(0.05);
    const offset = cam.getShakeOffset();
    expect(Math.hypot(offset.x, offset.y)).toBeGreaterThan(0);

    // Apos passar 600ms volta ao normal
    for (let i = 0; i < 15; i++) cam.step(0.05);
    expect(cam.getTimeScale()).toBe(1);
    expect(cam.getShakeOffset()).toEqual({ x: 0, y: 0 });
    expect(CHAIN_SLOWMO_DURATION).toBe(0.6);

    // Com prefers-reduced-motion ativo, nunca dispara
    const reduced = createCameraEffects({ reducedMotion: true });
    expect(reduced.triggerChain(3, 5)).toBe(false);
    expect(reduced.getTimeScale()).toBe(1);
    expect(reduced.getShakeOffset()).toEqual({ x: 0, y: 0 });
  });

  it('nao dispara tremor nem camera lenta em colisoes fracas ou isoladas', () => {
    const cam = createCameraEffects({ reducedMotion: false });
    expect(cam.triggerChain(0, 1)).toBe(false);
    expect(cam.triggerChain(1, 2)).toBe(false);
    expect(cam.isActive()).toBe(false);
    expect(cam.getTimeScale()).toBe(1);
    expect(cam.getShakeOffset()).toEqual({ x: 0, y: 0 });
  });

  it('reduz automaticamente particulas quando detecta engasgo', () => {
    const guard = createPerformanceGuard();
    expect(guard.mode).toBe('normal');
    expect(guard.maxParticles).toBe(PARTICLE_CAP_NORMAL);
    expect(guard.densityScale).toBe(DENSITY_NORMAL);

    // Simula 10 quadros lentos (~48ms -> ~20 fps) durante efeitos
    for (let i = 0; i < 10; i++) {
      guard.recordFrame(48, true);
    }

    expect(guard.mode).toBe('reduced');
    expect(guard.maxParticles).toBe(PARTICLE_CAP_REDUCED);
    expect(guard.densityScale).toBe(DENSITY_REDUCED);
  });

  it('mantem nivel normal de particulas quando a fluidez esta normal', () => {
    const guard = createPerformanceGuard();
    for (let i = 0; i < 40; i++) {
      guard.recordFrame(16.7, true);
    }

    expect(guard.mode).toBe('normal');
    expect(guard.maxParticles).toBe(PARTICLE_CAP_NORMAL);
    expect(guard.densityScale).toBe(DENSITY_NORMAL);
  });

  it('efeitos ligados, reduzidos ou desligados preservam exatamente a mesma fisica e pontuacao', () => {
    const board = {
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 5 },
      ducksMax: 4,
      capacitors: [
        { id: 'c1', x: 4, y: 4.5 },
        { id: 'c2', x: 5.5, y: 4.5 },
      ],
      entities: [
        { id: 'b1', type: 'common', x: 6.5, y: 5 },
        { id: 's1', type: 'stubborn', x: 5, y: 6.2 },
      ],
    };

    function runWithEffectsMode(mode) {
      const sim = createSimulation(board);
      const pool = createParticlePool(mode === 'off' ? 0 : mode === 'reduced' ? 200 : 600);
      const cam = createCameraEffects({ reducedMotion: mode === 'off' });
      const density = mode === 'off' ? 0 : mode === 'reduced' ? 0.35 : 1;

      launchDuck(sim, 0.02, 18);
      for (let i = 0; i < 1200 && sim.phase === 'flying'; i++) {
        cam.step(FIXED_DT);
        const res = stepSimulation(sim, FIXED_DT * cam.getTimeScale());
        for (const imp of res.impacts) {
          pool.emitImpact(imp.x, imp.y, imp.speed, imp.hitType, density);
        }
        for (const exp of res.explosions) {
          pool.emitExplosion(exp.x, exp.y, density);
        }
        for (const el of res.eliminations) {
          pool.emitBugEliminated(el.x, el.y, density);
        }
        if (res.explosions.length > 0) {
          cam.triggerChain(res.explosions.length, res.explosions.length + res.bugsEliminated);
        }
        pool.step(FIXED_DT);
      }

      return {
        score: sim.score,
        bounces: sim.bounces,
        phase: sim.phase,
        entities: sim.entities.map((e) => [e.id, e.alive, e.hp]),
        capacitors: sim.capacitors.map((c) => [c.id, c.intact]),
      };
    }

    const normal = runWithEffectsMode('normal');
    const reduced = runWithEffectsMode('reduced');
    const off = runWithEffectsMode('off');

    expect(reduced).toEqual(normal);
    expect(off).toEqual(normal);
  });
});
