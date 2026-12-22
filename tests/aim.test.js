import { describe, expect, it } from 'vitest';
import {
  DUCK_RADIUS,
  FORCE_LEVELS,
  MAX_LAUNCH_SPEED,
  adjustAimByKeyboard,
  clampForceLevel,
  computeAimFromPull,
  raycastFirstHit,
  speedForForceLevel,
} from '../src/logic/aim.js';

describe('aim and guide raycast', () => {
  it('calcula os 20 níveis de força e a primeira batida na direção real', () => {
    expect(FORCE_LEVELS).toBe(20);
    expect(speedForForceLevel(20)).toBeCloseTo(MAX_LAUNCH_SPEED, 6);
    expect(speedForForceLevel(1)).toBeCloseTo(MAX_LAUNCH_SPEED / 20, 6);

    const aim = computeAimFromPull(-2, 0);
    expect(aim.valid).toBe(true);
    expect(aim.angle).toBeCloseTo(0, 6);
    expect(aim.forceLevel).toBeGreaterThanOrEqual(1);
    expect(aim.forceLevel).toBeLessThanOrEqual(20);

    const hitHeatsink = raycastFirstHit(
      { x: 1, y: 5 },
      0,
      10,
      10,
      [{ x: 4, y: 4, w: 1, h: 2 }]
    );
    expect(hitHeatsink.hitType).toBe('heatsink');
    expect(hitHeatsink.x).toBeCloseTo(4 - DUCK_RADIUS, 5);
    expect(hitHeatsink.y).toBeCloseTo(5, 5);

    const hitBorder = raycastFirstHit({ x: 1, y: 5 }, Math.PI / 2, 10, 10, []);
    expect(hitBorder.hitType).toBe('border');
    expect(hitBorder.y).toBeCloseTo(10 - DUCK_RADIUS, 5);
  });

  it('cancela lançamento abaixo da força mínima sem descontar pato', () => {
    const canceled = computeAimFromPull(0.1, 0.1);
    expect(canceled.valid).toBe(false);
    expect(canceled.forceLevel).toBe(0);
    expect(canceled.speed).toBe(0);
  });

  it('ajusta ângulo e força por passos de teclado com a mesma linha-guia', () => {
    const base = { angle: 0, forceLevel: 10, speed: speedForForceLevel(10) };
    const coarse = adjustAimByKeyboard(base, { angleStep: 0.1, forceStep: 1, fine: false });
    const fine = adjustAimByKeyboard(base, { angleStep: 0.1, forceStep: 0, fine: true });

    expect(coarse.angle).toBeCloseTo(0.1, 6);
    expect(coarse.forceLevel).toBe(11);
    expect(fine.angle).toBeCloseTo(0.025, 6);

    const hit = raycastFirstHit({ x: 2, y: 2 }, fine.angle, 10, 10, []);
    expect(hit.hitType).toBe('border');
  });

  it('mantém nível de força entre o mínimo e o máximo', () => {
    expect(clampForceLevel(-5)).toBe(1);
    expect(clampForceLevel(0)).toBe(1);
    expect(clampForceLevel(25)).toBe(20);

    const low = adjustAimByKeyboard({ angle: 0, forceLevel: 1 }, { forceStep: -3 });
    const high = adjustAimByKeyboard({ angle: 0, forceLevel: 20 }, { forceStep: 5 });
    expect(low.forceLevel).toBe(1);
    expect(high.forceLevel).toBe(20);
  });
});
