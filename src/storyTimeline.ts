/*
 * The story's timeline, shared by the 3D scene and the text around it so both
 * agree on which product is in focus. p runs 0..1 through the story.
 *
 * One product at a time: each one arrives, holds while it turns and shows its
 * gesture, then leaves before the next arrives, so two packages never overlap.
 * After the fourth, the stage clears for the brand's closing invitation.
 */
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** [arrive from, arrive to, leave from, leave to] for each product. */
export const ACTS: [number, number, number, number][] = [
  [-0.12, 0, 0.16, 0.195], // cleanser: already there as the hero lifts
  [0.2, 0.235, 0.405, 0.44], // serum
  [0.445, 0.48, 0.645, 0.68], // moisturiser
  [0.685, 0.72, 0.85, 0.885], // sunscreen
];

/** The brand's closing invitation fades in over this span. */
export const FINALE: [number, number] = [0.89, 0.95];

export interface ActState {
  /** 0..1 arrival and departure, eased. */
  enter: number;
  leave: number;
  /** 0..1 across the product's whole stay: drives its continuous turn. */
  t: number;
  /** 0 → 1 → 0 within the hold: drives the product's own gesture. */
  gesture: number;
}

export function actAt(i: number, p: number): ActState {
  const [a, b, c, d] = ACTS[i];
  const mid = b + (c - b) * 0.45;
  return {
    enter: smooth(a, b, p),
    leave: smooth(c, d, p),
    t: clamp((p - a) / (d - a)),
    gesture: smooth(b, mid, p) * (1 - smooth(c - (c - b) * 0.2, d, p)),
  };
}

export const finaleAt = (p: number) => smooth(FINALE[0], FINALE[1], p);
