/*
 * Where things stand in the story, read from the page: CSS gives each act an
 * empty slot for its package (the pause one for the symbol), per screen shape. The 3D scene and the grounds behind it fit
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
    symbol: symbol ? box(symbol) : { x: 0, y: 0, w: 0, h: 0 },
  };
}

/**
 * Where the symbol stands in the opening, shared by the 3D scene and the
 * grounds so the water line meets its foot exactly. Pixels; r is the
 * symbol's radius on screen.
 */
export function heroFrame(width: number, height: number) {
  const wide = width / height >= 1;
  const short = wide && height <= 500;
  const side = width > 900;
  const frame = short
    ? { cx: 0.74, cy: 0.5, r: Math.min(0.27 * height, 0.17 * width) }
    : wide
      ? { cx: side ? 0.71 : 0.7, cy: 0.46, r: Math.min(0.36 * height, 0.23 * width) }
      : { cx: 0.5, cy: 0.29, r: Math.min(0.3 * width, 0.15 * height) };
  // Upright, or a phone held sideways, the words own the lower screen: the
  // water waits below it and rises with the story.
  const still = wide && !short;
  const horizon = still ? frame.cy * height + frame.r * 0.8 : height;
  return { ...frame, horizon, upright: !still };
}
