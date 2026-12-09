/*
 * The story's timeline, shared by the 3D scene, the grounds behind it and the
 * words, so all three agree on what is happening. p runs 0..1 through the
 * story: six stations (the four gestures, the symbol on its own, the close)
 * joined by five passages. Passages are long and holds short, so the page is
 * nearly always moving with the finger and never cuts from frame to frame.
 *
 * Inside a passage the order is fixed: the words leave, the next ground passes
 * in from the right while the packages travel with it (opaque, never through
 * one another), then the next words arrive. The last passage is the exception:
 * it goes down, as the page does (see travel).
 */
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export const PASSAGES: [number, number][] = [
  [0.09, 0.21], // water to the drop
  [0.27, 0.39], // drop to cream
  [0.45, 0.57], // cream to sunlight
  [0.63, 0.76], // sunlight to dusk: the symbol, alone
  [0.82, 0.95], // the symbol scrolls up; the four rise from below
];

/** Station i's resting point, for the progress rail. */
export const stationAt = (i: number) => (i === 0 ? 0.04 : (PASSAGES[i - 1][1] + (PASSAGES[i]?.[0] ?? 1)) / 2);

/** Linear 0..1 progress of a passage. */
export const passage = (i: number, p: number) => clamp((p - PASSAGES[i][0]) / (PASSAGES[i][1] - PASSAGES[i][0]));

/**
 * How far the packages and grounds have travelled in a passage. The last one is
 * linear: it is the page scrolling on, so it keeps step with the finger.
 */
export const travel = (i: number, p: number) => (i === 4 ? passage(i, p) : smooth(0.06, 0.94, passage(i, p)));

/**
 * Words of station i (0..4). h: 0..1 as the hero scrolls away. The symbol's
 * words never fade out: they scroll up with their screen.
 */
export function wordsAt(i: number, h: number, p: number) {
  // They wait until the passing ground has crossed their place; the first ones
  // until the camera is all but through the symbol.
  // Tratar's tall word stands at the very edge, where the bottle leaves last.
  const from = i === 1 ? 0.8 : 0.7;
  const enter = i === 0 ? smooth(0.68, 0.98, h) : smooth(from, 0.99, passage(i - 1, p));
  const leave = i < 4 ? smooth(0, 0.32, passage(i, p)) : 0;
  return { enter, leave };
}

/** Across product i's whole stay, and its own gesture while it holds. */
export function holdAt(i: number, p: number) {
  const from = i === 0 ? -0.06 : PASSAGES[i - 1][0];
  const to = PASSAGES[i][1];
  const settled = i === 0 ? 0 : PASSAGES[i - 1][1];
  const leaving = PASSAGES[i][0];
  const mid = settled + (leaving - settled) * 0.6;
  return {
    t: clamp((p - from) / (to - from)),
    gesture: smooth(settled - 0.04, mid, p) * (1 - smooth(leaving, leaving + 0.06, p)),
  };
}

/** How far the serum's pipette is drawn out of its bottle, 0..1. */
export const pipetteOut = (p: number) => smooth(0.182, 0.216, p) * (1 - smooth(0.266, 0.294, p));

/*
 * How the scroll is shared out. Each pair is [timeline point, weight up to it]:
 * the serum's scene gets some more scroll than its length, for the dropper.
 */
const PACE: [number, number][] = [
  [0.18, 1],
  [0.29, 1.7],
  [1, 1],
];
const TOTAL = PACE.reduce((sum, [to, weight], i) => sum + (to - (PACE[i - 1]?.[0] ?? 0)) * weight, 0);

/** Timeline point for a share of the story's scroll, 0..1. */
export function pace(share: number) {
  let left = clamp(share) * TOTAL;
  let from = 0;
  for (const [to, weight] of PACE) {
    const room = (to - from) * weight;
    if (left <= room) return from + left / weight;
    left -= room;
    from = to;
  }
  return 1;
}

/** The share of the scroll at which a timeline point is reached. */
export function unpace(p: number) {
  let sum = 0;
  let from = 0;
  for (const [to, weight] of PACE) {
    sum += (clamp(Math.min(p, to)) - from) * weight;
    if (p <= to) break;
    from = to;
  }
  return sum / TOTAL;
}
