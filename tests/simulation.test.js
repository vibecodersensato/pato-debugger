import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  MAX_FLIGHT_SECONDS,
  STOP_SPEED,
  createSimulation,
  launchDuck,
  resetSimulation,
  stepFixed,
} from '../src/logic/simulation.js';

describe('duck launch simulation', () => {
  it('desacelera força máxima até velocidade menor que 0,2 casa/s', () => {
    const openBoard = {
      id: 'open',
      cols: 30,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 5,
      heatsinks: [],
    };
    const sim = createSimulation(openBoard);
    expect(launchDuck(sim, 0, 20)).toBe(true);

    let elapsed = 0;
    let ended = false;
    while (!ended && elapsed < 12) {
      const ev = stepFixed(sim, FIXED_DT);
      elapsed += FIXED_DT;
      ended = ev.ended;
    }

    expect(ended).toBe(true);
    expect(Math.hypot(sim.duck.vx, sim.duck.vy)).toBeLessThan(STOP_SPEED);
    expect(elapsed).toBeGreaterThan(6.3);
    expect(elapsed).toBeLessThan(7.3);
  });

  it('encerra o lançamento automaticamente aos 10 segundos', () => {
    const sim = createSimulation({
      id: 'timeout-board',
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      heatsinks: [],
    });
    launchDuck(sim, 0, 20);

    let ev = { ended: false, reason: null };
    for (let i = 0; i < 650; i++) {
      // keep velocity above stop speed to simulate endless motion
      if (sim.phase === 'flying') {
        sim.duck.vx = 2;
        sim.duck.vy = 0;
      }
      ev = stepFixed(sim, FIXED_DT);
      if (ev.ended) break;
    }

    expect(ev.ended).toBe(true);
    expect(ev.reason).toBe('timeout');
    expect(sim.ducksRemaining).toBe(2);
    expect(sim.phase).toBe('aiming');
  });

  it('quica nas bordas e no dissipador reduzindo parte da velocidade', () => {
    const sim = createSimulation({
      id: 'bounce-board',
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 5,
      heatsinks: [{ x: 4, y: 4, w: 1, h: 2 }],
    });
    launchDuck(sim, 0, 20);
    const startSpeed = Math.hypot(sim.duck.vx, sim.duck.vy);

    let bouncedHeatsink = false;
    let speedAfterBounce = startSpeed;
    for (let i = 0; i < 60; i++) {
      const ev = stepFixed(sim, FIXED_DT);
      if (ev.bounced && ev.hitType === 'heatsink') {
        bouncedHeatsink = true;
        speedAfterBounce = Math.hypot(sim.duck.vx, sim.duck.vy);
        break;
      }
    }

    expect(bouncedHeatsink).toBe(true);
    expect(sim.duck.vx).toBeLessThan(0);
    expect(speedAfterBounce).toBeLessThan(startSpeed);
  });

  it('encerra vaivém repetido em dissipador após 10 segundos sem travar', () => {
    const sim = createSimulation({
      id: 'loop-board',
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 5,
      heatsinks: [{ x: 4, y: 0, w: 1, h: 10 }],
    });
    launchDuck(sim, 0, 20);

    let ev = { ended: false, reason: null };
    const maxSteps = Math.ceil((MAX_FLIGHT_SECONDS + 1) / FIXED_DT);
    for (let i = 0; i < maxSteps; i++) {
      if (sim.phase === 'flying') {
        const s = Math.hypot(sim.duck.vx, sim.duck.vy);
        if (s < 3 && s > 0) {
          sim.duck.vx = (sim.duck.vx / s) * 6;
          sim.duck.vy = (sim.duck.vy / s) * 6;
        }
      }
      ev = stepFixed(sim, FIXED_DT);
      if (ev.ended) break;
    }

    expect(ev.ended).toBe(true);
    expect(ev.reason).toBe('timeout');
    expect(sim.bounces).toBeGreaterThan(2);
  });

  it('preserva ângulo e força do último lançamento na tentativa atual', () => {
    const sim = createSimulation({
      id: 'last-aim',
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 5,
      heatsinks: [],
    });
    expect(sim.lastAim).toBeNull();

    launchDuck(sim, 0.35, 14);
    for (let i = 0; i < 620 && sim.phase === 'flying'; i++) {
      stepFixed(sim, FIXED_DT);
    }

    expect(sim.lastAim).not.toBeNull();
    expect(sim.lastAim.angle).toBeCloseTo(0.35, 6);
    expect(sim.lastAim.forceLevel).toBe(14);
  });

  it('limpa a marca da última mira ao iniciar ou reiniciar a placa', () => {
    const sim = createSimulation({
      id: 'reset-aim',
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 5,
      heatsinks: [],
    });
    expect(sim.lastAim).toBeNull();

    launchDuck(sim, 0.2, 10);
    expect(sim.lastAim).not.toBeNull();

    resetSimulation(sim);
    expect(sim.lastAim).toBeNull();
    expect(sim.ducksRemaining).toBe(5);
    expect(sim.phase).toBe('aiming');
  });
});
