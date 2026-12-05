/*
 * Where things stand in the story, read from the page: CSS gives each act an
 * empty slot for its package (and the close a shelf with four), per screen
 * shape. The 3D scene and the material behind it fit themselves to those
 * boxes, so they can never land on the words.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageBoxes {
  /** One per act. */
  slots: Box[];
  /** One per act: where the symbol, as a lens, shows a detail of the package. */
  lenses: Box[];
  /** One per product on the closing shelf. */
  lineup: Box[];
  /** The symbol's small place over the closing title (h = 0 when hidden). */
  mark: Box;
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
  const mark = panel.querySelector("[data-mark]");
  return {
    slots: all("[data-slot]"),
    lenses: all("[data-lens-slot]"),
    lineup: all("[data-lineup]"),
    mark: mark ? box(mark) : { x: 0, y: 0, w: 0, h: 0 },
  };
}
