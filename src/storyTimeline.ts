/*
 * The story's product timeline, shared by the 3D scene and the text around
 * it so both agree on which product is in focus. p runs 0..1 through the
 * story. Focus moves from one product to the next in short, eased hand-overs
 * with holds between them; the finale lines the four up as a routine.
 */
const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** 0 = cleanser, 1 = serum, 2 = moisturiser, 3 = sunscreen. */
export const focusAt = (p: number) =>
  smooth(0.24, 0.34, p) + smooth(0.56, 0.64, p) + smooth(0.74, 0.82, p);

/** 0 = one product in focus, 1 = all four side by side. */
export const finaleAt = (p: number) => smooth(0.86, 0.96, p);

/** Middle of each product's hold, for its slow scroll-linked turn. */
export const HOLD_CENTRES = [0.12, 0.45, 0.69, 0.84];
