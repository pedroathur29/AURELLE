/*
 * Work the first screen does not need: it runs once the page has loaded and
 * the browser is idle, or at once if the visitor starts moving before that.
 */
const EVENTS = ["scroll", "wheel", "pointerdown", "pointermove", "touchstart", "keydown"] as const;

export function whenNeeded(task: () => void) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    EVENTS.forEach((e) => window.removeEventListener(e, run));
    task();
  };
  EVENTS.forEach((e) => window.addEventListener(e, run, { passive: true }));
  const idle = () =>
    "requestIdleCallback" in window ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 400);
  // A page restored part-way down needs it straight away.
  if (window.scrollY > 0) run();
  else if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

/**
 * Work only a visitor who moves will ever see: it starts with their first
 * scroll, touch, pointer or key (at once on a page restored part-way down).
 */
export function onFirstMove(task: () => void) {
  if (window.scrollY > 0) return task();
  const run = () => {
    EVENTS.forEach((e) => window.removeEventListener(e, run));
    task();
  };
  EVENTS.forEach((e) => window.addEventListener(e, run, { passive: true }));
}

/** Gives the browser a turn between two heavy steps. */
export const breathe = () => new Promise<void>((done) => setTimeout(done, 0));
