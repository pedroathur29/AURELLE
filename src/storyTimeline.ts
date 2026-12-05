/*
 * The story's timeline, shared by the 3D scene, the material behind it and
 * the words, so all three agree on what is happening. p runs 0..1 through
 * the story: four holds, three passages between products and a last passage
 * that gathers the four into the closing line-up.
 *
 * Inside a passage the order is fixed: the words leave, then the packages
 * travel (opaque, never through one another), then the next words arrive.
 */
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export const PASSAGES: [number, number][] = [
  [0.12, 0.23], // water to drop
  [0.34, 0.45], // drop to cream
  [0.56, 0.67], // cream to sunlight
  [0.78, 0.92], // sunlight to the line-up
];

/** Linear 0..1 progress of a passage. */
export const passage = (i: number, p: number) => clamp((p - PASSAGES[i][0]) / (PASSAGES[i][1] - PASSAGES[i][0]));

/** How far the packages and the material have travelled in a passage. */
export const travel = (i: number, p: number) => smooth(0.14, 0.86, passage(i, p));

/** Words of act i (0..3; 4 is the close). h: 0..1 as the hero scrolls away. */
export function wordsAt(i: number, h: number, p: number) {
  const enter = i === 0 ? smooth(0.7, 1, h) : smooth(0.82, 1, passage(i - 1, p));
  const leave = i < 4 ? smooth(0, 0.2, passage(i, p)) : 0;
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
    gesture: smooth(settled - 0.03, mid, p) * (1 - smooth(leaving, leaving + 0.05, p)),
  };
}
