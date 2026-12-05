/*
 * The collection's editorial rhythm, as a pure function of how many cards
 * are shown, so the same layout holds for 1 product or 15, before and after
 * filtering.
 *
 * Cards come in runs of six: a feature (tall, two rows) beside two side
 * cards, then three thirds. The feature changes sides from one run to the
 * next. A short last run is closed without holes: a lone card spans the
 * width, two cards share it in halves.
 */
export type Variant = "feature" | "side" | "third" | "half" | "wide";

export interface Slot {
  variant: Variant;
  /** The feature's side in its run. */
  flip: boolean;
}

export function layoutFor(count: number): Slot[] {
  const slots: Slot[] = [];
  for (let start = 0; start < count; start += 6) {
    const run = Math.min(6, count - start);
    const flip = (start / 6) % 2 === 1;
    const head = run >= 3 ? 3 : run;
    const tail = run - head;

    if (head === 1) slots.push({ variant: "wide", flip });
    else if (head === 2) slots.push({ variant: "half", flip }, { variant: "half", flip });
    else slots.push({ variant: "feature", flip }, { variant: "side", flip }, { variant: "side", flip });

    if (tail === 1) slots.push({ variant: "wide", flip: !flip });
    else if (tail === 2) slots.push({ variant: "half", flip }, { variant: "half", flip });
    else if (tail === 3) for (let i = 0; i < 3; i++) slots.push({ variant: "third", flip });
  }
  return slots;
}
