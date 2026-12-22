export const BUG_BASE_POINTS = 100;
export const CAPACITOR_POINTS = 50;
export const FEATURE_PENALTY = 200;
export const DUCK_BONUS_POINTS = 250;

export function computeLaunchScore({
  bugsEliminated = 0,
  capacitorsExploded = 0,
  featureHit = false,
} = {}) {
  const bugs = Math.max(0, Math.floor(bugsEliminated));
  const caps = Math.max(0, Math.floor(capacitorsExploded));

  const bugPoints = (BUG_BASE_POINTS * bugs * (bugs + 1)) / 2;
  const capacitorPoints = CAPACITOR_POINTS * caps;
  const rawPoints = bugPoints + capacitorPoints;
  const penalty = featureHit ? FEATURE_PENALTY : 0;

  return {
    bugsEliminated: bugs,
    capacitorsExploded: caps,
    bugPoints,
    capacitorPoints,
    rawPoints,
    penalty,
    netDelta: rawPoints - penalty,
  };
}

export function applyLaunchScore(currentTotal, launchStats) {
  const base = Math.max(0, Number.isFinite(currentTotal) ? currentTotal : 0);
  const { netDelta } = computeLaunchScore(launchStats);
  return Math.max(0, base + netDelta);
}

export function computeBoardResult({
  mode = 'campaign',
  accumulatedScore = 0,
  ducksMax = 0,
  ducksRemaining = 0,
  goals = {},
  cleared = false,
} = {}) {
  const safeScore = Math.max(0, Number.isFinite(accumulatedScore) ? accumulatedScore : 0);
  const safeMax = Math.max(0, Math.floor(ducksMax));
  const safeRemaining = Math.max(0, Math.min(safeMax, Math.floor(ducksRemaining)));
  const ducksUsed = Math.max(0, safeMax - safeRemaining);
  const isCleared = Boolean(cleared);

  const ducksBonus = isCleared && mode === 'campaign' ? safeRemaining * DUCK_BONUS_POINTS : 0;
  const finalScore = safeScore + ducksBonus;

  let stars = 0;
  if (isCleared) {
    stars = 1;
    if (Number.isFinite(goals?.ducksUsedMax) && ducksUsed <= goals.ducksUsedMax) {
      stars += 1;
    }
    if (Number.isFinite(goals?.scoreMin) && finalScore >= goals.scoreMin) {
      stars += 1;
    }
  }

  return {
    cleared: isCleared,
    ducksUsed,
    ducksRemaining: safeRemaining,
    ducksBonus,
    finalScore,
    stars: Math.min(3, stars),
  };
}
