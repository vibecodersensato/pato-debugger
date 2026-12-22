import { describe, expect, it } from 'vitest';
import {
  TILE_HEIGHT,
  TILE_WIDTH,
  boardToScreen,
  computeBoardLayout,
  depthOf,
  screenToBoard,
} from '../src/logic/iso.js';

describe('iso projection', () => {
  it('ordena profundidade e converte 64×32 sem distorcer', () => {
    expect(TILE_WIDTH).toBe(64);
    expect(TILE_HEIGHT).toBe(32);

    const layout = { originX: 320, originY: 120, scale: 0.9 };
    const samples = [
      { bx: 0, by: 0 },
      { bx: 9.5, by: 0.5 },
      { bx: 0.5, by: 9.5 },
      { bx: 13.5, by: 13.5 },
      { bx: 5.25, by: 7.75 },
    ];

    for (const sample of samples) {
      const screen = boardToScreen(sample.bx, sample.by, layout);
      const back = screenToBoard(screen.x, screen.y, layout);
      expect(back.bx).toBeCloseTo(sample.bx, 6);
      expect(back.by).toBeCloseTo(sample.by, 6);
    }

    expect(depthOf(0, 0)).toBeLessThan(depthOf(4, 2));
    expect(depthOf(4, 2)).toBeLessThan(depthOf(9, 9));
  });

  it('enquadra placa 14x14 sem cortar bordas em tela pequena de celular', () => {
    const portrait = computeBoardLayout(14, 14, 360, 640);
    const landscape = computeBoardLayout(14, 14, 640, 360);

    for (const [layout, w, h] of [
      [portrait, 360, 640],
      [landscape, 640, 360],
    ]) {
      const corners = [
        boardToScreen(0, 0, layout),
        boardToScreen(14, 0, layout),
        boardToScreen(0, 14, layout),
        boardToScreen(14, 14, layout),
      ];

      for (const c of corners) {
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x).toBeLessThanOrEqual(w);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeLessThanOrEqual(h);
      }
    }
  });
});
