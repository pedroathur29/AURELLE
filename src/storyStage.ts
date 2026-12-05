/*
 * Where things stand in the story, read from the page: CSS gives each act an
 * empty slot for its package (the pause one for the symbol, the close a shelf
 * with four), per screen shape. The 3D scene and the grounds behind it fit
 * themselves to those boxes, so they can never land on the words.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageBoxes {
  /** One per gesture. */
  slots: Box[];
  /** One per product on the closing group. */
  lineup: Box[];
  /** Where the symbol stands on its own (h = 0 when hidden). */
  symbol: Box;
}

/** Pixels relative to the story's sticky panel, which fills the screen. */
export function measureStage(): StageBoxes | null {
  const panel = document.querySelector<HTMLElement>(".story__sticky");
  if (!panel) return null;
  const origin = panel.getBoundingClientRect();
  const box = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
  };
  const all = (selector: string) => Array.from(panel.querySelectorAll(selector), box);
  const symbol = panel.querySelector("[data-symbol-slot]");
  return {
    slots: all("[data-slot]"),
    lineup: all("[data-lineup]"),
    symbol: symbol ? box(symbol) : { x: 0, y: 0, w: 0, h: 0 },
  };
}
