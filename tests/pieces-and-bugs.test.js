import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  KEY_BOUNCE_SPEED,
  countRemainingBugs,
  createSimulation,
  launchDuck,
  stepFixed,
} from '../src/logic/simulation.js';

function runUntilIdle(sim, maxSteps = 700) {
  const explosions = [];
  for (let i = 0; i < maxSteps && sim.phase === 'flying'; i++) {
    const ev = stepFixed(sim, FIXED_DT);
    if (ev.explosions.length > 0) explosions.push(...ev.explosions);
  }
  return { explosions };
}

describe('pieces and bugs simulation', () => {
  it('estoura capacitor a 6 casas/s ou mais e propaga cadeia no raio de 2 casas', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      capacitors: [
        { id: 'c1', x: 3, y: 4.5 },
        { id: 'c2', x: 4.8, y: 4.5 },
        { id: 'c3', x: 8, y: 8 },
      ],
      entities: [{ id: 'b1', type: 'common', x: 6.4, y: 5 }],
    });

    // Forca 15 -> 9 casas/s (acima de 6 casas/s ao atingir c1)
    launchDuck(sim, 0, 15);
    const { explosions } = runUntilIdle(sim);

    expect(sim.capacitors[0].intact).toBe(false);
    expect(sim.capacitors[1].intact).toBe(false);
    expect(sim.capacitors[2].intact).toBe(true);
    expect(explosions.length).toBe(2);
    expect(sim.entities[0].alive).toBe(false);
    expect(sim.score).toBe(200); // 2 capacitores (100) + 1 bug (100)
  });

  it('nao estoura capacitor em batida abaixo de 6 casas/s', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      capacitors: [{ id: 'c1', x: 3, y: 4.5 }],
    });

    // Forca 6 -> 3.6 casas/s (abaixo de 6 casas/s)
    launchDuck(sim, 0, 6);
    const { explosions } = runUntilIdle(sim);

    expect(sim.capacitors[0].intact).toBe(true);
    expect(explosions.length).toBe(0);
    expect(sim.bounces).toBeGreaterThanOrEqual(1);
  });

  it('tecla mecanica devolve o pato a 10 casas/s', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5.5 },
      ducksMax: 3,
      keys: [{ id: 'k1', x: 4, y: 5 }],
    });

    // Forca 6 -> 3.6 casas/s; ao bater na tecla, devolve a 10 casas/s
    launchDuck(sim, 0, 6);
    let postBounceSpeed = 0;
    for (let i = 0; i < 120 && sim.phase === 'flying'; i++) {
      const ev = stepFixed(sim, FIXED_DT);
      if (ev.hitType === 'key') {
        postBounceSpeed = Math.hypot(sim.duck.vx, sim.duck.vy);
        break;
      }
    }

    expect(postBounceSpeed).toBeGreaterThan(KEY_BOUNCE_SPEED - 0.5);
    expect(postBounceSpeed).toBeLessThanOrEqual(KEY_BOUNCE_SPEED + 0.1);
  });

  it('ventoinha empurra o pato na area de ate 3 casas a frente', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2.5, y: 2 },
      ducksMax: 3,
      fans: [{ id: 'f1', x: 1, y: 4, dir: 'E' }],
    });

    // Lanca reto para baixo (y+) cruzando a linha y=4..5 dentro das 3 casas (x=2..5)
    launchDuck(sim, Math.PI / 2, 10);
    for (let i = 0; i < 60 && sim.phase === 'flying'; i++) {
      stepFixed(sim, FIXED_DT);
    }

    expect(sim.duck.vx).toBeGreaterThan(1);
    expect(sim.duck.x).toBeGreaterThan(2.6);
  });

  it('pasta termica freia o pato enquanto atravessa a casa', () => {
    const plain = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 5.5 },
      ducksMax: 3,
    });
    const withPaste = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 5.5 },
      ducksMax: 3,
      thermalPastes: [{ x: 3, y: 5, w: 2, h: 1 }],
    });

    launchDuck(plain, 0, 12);
    launchDuck(withPaste, 0, 12);
    for (let i = 0; i < 45; i++) {
      stepFixed(plain, FIXED_DT);
      stepFixed(withPaste, FIXED_DT);
    }

    const plainSpeed = Math.hypot(plain.duck.vx, plain.duck.vy);
    const pasteSpeed = Math.hypot(withPaste.duck.vx, withPaste.duck.vy);
    expect(pasteSpeed).toBeLessThan(plainSpeed * 0.65);
  });

  it('pecas nao afetam o pato fora da area de influencia', () => {
    const base = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 1.5 },
      ducksMax: 3,
    });
    const withFarPieces = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 1.5 },
      ducksMax: 3,
      keys: [{ id: 'k1', x: 8, y: 8 }],
      fans: [{ id: 'f1', x: 1, y: 8, dir: 'E' }],
      thermalPastes: [{ x: 5, y: 8, w: 2, h: 1 }],
    });

    launchDuck(base, 0, 10);
    launchDuck(withFarPieces, 0, 10);
    for (let i = 0; i < 40; i++) {
      stepFixed(base, FIXED_DT);
      stepFixed(withFarPieces, FIXED_DT);
    }

    expect(withFarPieces.duck.x).toBeCloseTo(base.duck.x, 6);
    expect(withFarPieces.duck.y).toBeCloseTo(base.duck.y, 6);
    expect(withFarPieces.duck.vx).toBeCloseTo(base.duck.vx, 6);
    expect(withFarPieces.duck.vy).toBeCloseTo(base.duck.vy, 6);
  });

  it('bug comum e eliminado no primeiro golpe valido ou explosao', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [{ id: 'b1', type: 'common', x: 4, y: 5 }],
    });

    launchDuck(sim, 0, 10);
    runUntilIdle(sim);

    expect(sim.entities[0].alive).toBe(false);
    expect(countRemainingBugs(sim)).toBe(0);
    expect(sim.phase).toBe('won');
  });

  it('bug teimoso sofre dano no primeiro golpe e e eliminado no segundo', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [{ id: 's1', type: 'stubborn', x: 4, y: 5 }],
    });

    // Primeiro golpe valido
    launchDuck(sim, 0, 8);
    runUntilIdle(sim);
    expect(sim.entities[0].alive).toBe(true);
    expect(sim.entities[0].damaged).toBe(true);
    expect(sim.entities[0].hp).toBe(1);
    expect(sim.phase).toBe('aiming');

    // Segundo golpe valido
    launchDuck(sim, 0, 8);
    runUntilIdle(sim);
    expect(sim.entities[0].alive).toBe(false);
    expect(sim.phase).toBe('won');
  });

  it('batida abaixo de 1,5 casa/s nao atinge bugs', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [{ id: 'b1', type: 'common', x: 3.1, y: 5 }],
    });

    // Forca 2 -> 1.2 casas/s (abaixo de 1.5 casa/s)
    launchDuck(sim, 0, 2);
    runUntilIdle(sim);

    expect(sim.entities[0].alive).toBe(true);
    expect(countRemainingBugs(sim)).toBe(1);
  });

  it('bug intermitente alterna entre visivel e sumido a cada 2 segundos', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 1.5 },
      ducksMax: 3,
      entities: [{ id: 'i1', type: 'intermittent', x: 8.5, y: 8.5 }],
    });

    launchDuck(sim, 0, 20);
    expect(sim.entities[0].visible).toBe(true);

    // Avanca ~2.1s
    for (let i = 0; i < 126; i++) stepFixed(sim, FIXED_DT);
    expect(sim.entities[0].visible).toBe(false);

    // Avanca mais ~2.0s (total ~4.1s)
    for (let i = 0; i < 120; i++) stepFixed(sim, FIXED_DT);
    expect(sim.entities[0].visible).toBe(true);
  });

  it('bug intermitente sumido deixa o pato atravessar mas e atingido por explosao', () => {
    const passSim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [{ id: 'i1', type: 'intermittent', x: 4, y: 5, startsVisible: false }],
    });

    launchDuck(passSim, 0, 12);
    runUntilIdle(passSim);
    expect(passSim.entities[0].alive).toBe(true);

    const blastSim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      capacitors: [{ id: 'c1', x: 3.5, y: 4.5 }],
      entities: [{ id: 'i2', type: 'intermittent', x: 5.2, y: 5, startsVisible: false }],
    });

    launchDuck(blastSim, 0, 16);
    runUntilIdle(blastSim);
    expect(blastSim.entities[0].alive).toBe(false);
  });

  it('placa e considerada limpa deixando a Funcionalidade intacta', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [
        { id: 'b1', type: 'common', x: 4, y: 5 },
        { id: 'f1', type: 'feature', x: 8, y: 8 },
      ],
    });

    launchDuck(sim, 0, 10);
    runUntilIdle(sim);

    expect(sim.phase).toBe('won');
    expect(sim.entities[1].alive).toBe(true);
    expect(sim.boardResult?.cleared).toBe(true);
  });

  it('atingir Funcionalidade mantem a peca e desconta 200 pontos no maximo uma vez por lancamento sem ficar negativo', () => {
    const sim = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      entities: [
        { id: 'f1', type: 'feature', x: 4, y: 5 },
        { id: 'b1', type: 'common', x: 8, y: 8 },
      ],
    });

    // Comecando com 0 pontos, acertar a Funcionalidade nao fica negativo
    launchDuck(sim, 0, 10);
    runUntilIdle(sim);
    expect(sim.entities[0].alive).toBe(true);
    expect(sim.score).toBe(0);

    // Com 500 pontos acumulados e 2 hits (explosao + pato) no mesmo lancamento, desconta apenas 200
    const simMulti = createSimulation({
      cols: 10,
      rows: 10,
      usbPort: { x: 2, y: 5 },
      ducksMax: 3,
      capacitors: [{ id: 'c1', x: 3.5, y: 4.5 }],
      entities: [
        { id: 'f1', type: 'feature', x: 5, y: 5 },
        { id: 'b1', type: 'common', x: 8, y: 8 },
      ],
    });
    simMulti.score = 500;
    launchDuck(simMulti, 0, 16);
    runUntilIdle(simMulti);
    // 500 + 50 (capacitor) - 200 (penalidade max 1x) = 350
    expect(simMulti.entities[0].alive).toBe(true);
    expect(simMulti.score).toBe(350);
  });

  it('mesmo lancamento repetido produz exatamente o mesmo resultado', () => {
    const board = {
      cols: 10,
      rows: 10,
      usbPort: { x: 1.5, y: 5 },
      ducksMax: 4,
      capacitors: [
        { id: 'c1', x: 4, y: 4.5 },
        { id: 'c2', x: 5.5, y: 4.5 },
      ],
      keys: [{ id: 'k1', x: 7, y: 2 }],
      fans: [{ id: 'f1', x: 2, y: 7, dir: 'E' }],
      thermalPastes: [{ x: 3, y: 5, w: 1, h: 1 }],
      entities: [
        { id: 'b1', type: 'common', x: 6.5, y: 5 },
        { id: 's1', type: 'stubborn', x: 5, y: 6.5 },
      ],
    };

    const simA = createSimulation(board);
    const simB = createSimulation(board);
    launchDuck(simA, 0.04, 18);
    launchDuck(simB, 0.04, 18);
    runUntilIdle(simA);
    runUntilIdle(simB);

    expect(simA.score).toBe(simB.score);
    expect(simA.bounces).toBe(simB.bounces);
    expect(simA.entities.map((e) => [e.alive, e.hp])).toEqual(
      simB.entities.map((e) => [e.alive, e.hp])
    );
  });
});
