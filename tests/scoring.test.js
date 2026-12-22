import { describe, expect, it } from 'vitest';
import {
  applyLaunchScore,
  computeBoardResult,
  computeLaunchScore,
} from '../src/logic/scoring.js';

describe('scoring', () => {
  it('calcula pontos crescentes por lancamento para bugs e capacitores', () => {
    const combo = computeLaunchScore({ bugsEliminated: 2, capacitorsExploded: 3 });
    expect(combo.capacitorPoints).toBe(150);
    expect(combo.bugPoints).toBe(300);
    expect(combo.rawPoints).toBe(450);
    expect(combo.netDelta).toBe(450);

    const fourBugs = computeLaunchScore({ bugsEliminated: 4, capacitorsExploded: 0 });
    expect(fourBugs.bugPoints).toBe(1000);
    expect(fourBugs.rawPoints).toBe(1000);
  });

  it('aplica penalidade da funcionalidade no fechamento sem ficar negativo', () => {
    expect(applyLaunchScore(0, { bugsEliminated: 2, featureHit: true })).toBe(100);
    expect(applyLaunchScore(0, { bugsEliminated: 0, featureHit: true })).toBe(0);
    expect(applyLaunchScore(150, { bugsEliminated: 0, featureHit: true })).toBe(0);
    expect(applyLaunchScore(500, { bugsEliminated: 1, featureHit: true })).toBe(400);
  });

  it('soma bonus de patos restantes na campanha e calcula ate 3 estrelas', () => {
    const result = computeBoardResult({
      mode: 'campaign',
      accumulatedScore: 750,
      ducksMax: 4,
      ducksRemaining: 2,
      goals: { ducksUsedMax: 2, scoreMin: 1200 },
      cleared: true,
    });

    expect(result.ducksUsed).toBe(2);
    expect(result.ducksBonus).toBe(500);
    expect(result.finalScore).toBe(1250);
    expect(result.stars).toBe(3);

    const twoStars = computeBoardResult({
      mode: 'campaign',
      accumulatedScore: 750,
      ducksMax: 4,
      ducksRemaining: 1,
      goals: { ducksUsedMax: 2, scoreMin: 1000 },
      cleared: true,
    });
    expect(twoStars.ducksBonus).toBe(250);
    expect(twoStars.finalScore).toBe(1000);
    expect(twoStars.stars).toBe(2);

    const defeat = computeBoardResult({
      mode: 'campaign',
      accumulatedScore: 600,
      ducksMax: 4,
      ducksRemaining: 0,
      goals: { ducksUsedMax: 2, scoreMin: 500 },
      cleared: false,
    });
    expect(defeat.ducksBonus).toBe(0);
    expect(defeat.stars).toBe(0);
  });

  it('nao aplica bonus de patos restantes no desafio sem fim', () => {
    const endless = computeBoardResult({
      mode: 'endless',
      accumulatedScore: 750,
      ducksMax: 5,
      ducksRemaining: 3,
      goals: { ducksUsedMax: 2, scoreMin: 700 },
      cleared: true,
    });

    expect(endless.ducksBonus).toBe(0);
    expect(endless.finalScore).toBe(750);
  });
});
