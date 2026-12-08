import { stationAt, unpace } from "./storyTimeline";

/*
 * The story is read a scene at a time: one turn of the wheel, one swipe or one
 * arrow key travels to the next scene at the story's own speed, however hard
 * the gesture was. Outside the story the page scrolls as usual, and "Pular
 * para os produtos" leaves it at once. The scrollbar, links and the rail are
 * never intercepted. Off with reduced motion and in the still story.
 */
export function initSteps() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  const story = document.getElementById("story");
  const sticky = story?.querySelector<HTMLElement>(".story__sticky");
  const skip = story?.querySelector<HTMLAnchorElement>("[data-skip]");
  if (!story || !sticky || !skip) return;

  /** The top of the page, each scene's resting place, and the close. */
  const stops = () => {
    const start = story.offsetTop;
    const length = story.offsetHeight - sticky.offsetHeight;
    const scenes = [0, 1, 2, 3, 4].map((i) => start + length * unpace(stationAt(i)));
    return [0, ...scenes, start + length].map(Math.round);
  };

  let frame = 0;
  // After a trip, the wheel's leftover momentum is swallowed until it rests.
  let quietUntil = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const travel = (to: number) => {
    stop();
    const from = window.scrollY;
    const far = Math.abs(to - from) / window.innerHeight;
    const duration = Math.min(2100, Math.max(1100, 800 + far * 550));
    let began = 0;
    const tick = (now: number) => {
      began ||= now;
      const t = Math.min(1, (now - began) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      window.scrollTo({ top: from + (to - from) * eased, behavior: "instant" });
      frame = t < 1 ? requestAnimationFrame(tick) : 0;
    };
    frame = requestAnimationFrame(tick);
  };

  /** Where a gesture in this direction leads, or null to let the page scroll. */
  const next = (direction: 1 | -1, reach = 0): number | null => {
    if (root.classList.contains("is-static") || root.classList.contains("nav-open")) return null;
    const all = stops();
    const end = all[all.length - 1];
    const y = window.scrollY;
    if (y > end + 4) {
      // Coming back up from below: arrive at the close instead of flying past.
      return direction < 0 && y - reach <= end ? end : null;
    }
    if (direction > 0) return all.find((s) => s > y + 8) ?? null;
    return [...all].reverse().find((s) => s < y - 8) ?? null;
  };

  const outside = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest("dialog, .site-header, .site-menu");

  window.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || outside(event.target) || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const now = performance.now();
      if (frame || now < quietUntil) {
        event.preventDefault();
        quietUntil = now + 180;
        return;
      }
      const reach = event.deltaY * (event.deltaMode === 1 ? 40 : 1);
      const to = next(event.deltaY > 0 ? 1 : -1, Math.abs(reach));
      if (to === null) return;
      event.preventDefault();
      quietUntil = now + 180;
      travel(to);
    },
    { passive: false },
  );

  // Touch: the first movement decides whether the swipe belongs to the story.
  let touch: { x: number; y: number; claimed: boolean | null; done: boolean } | null = null;
  window.addEventListener(
    "touchstart",
    (event) => {
      touch =
        event.touches.length === 1 && !outside(event.target)
          ? { x: event.touches[0].clientX, y: event.touches[0].clientY, claimed: null, done: false }
          : null;
    },
    { passive: true },
  );
  window.addEventListener(
    "touchmove",
    (event) => {
      if (!touch || event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - touch.x;
      const dy = touch.y - event.touches[0].clientY;
      if (touch.claimed === null) {
        if (Math.abs(dy) < 3 && Math.abs(dx) < 3) return;
        const vertical = Math.abs(dy) > Math.abs(dx);
        touch.claimed = vertical && (frame !== 0 || next(dy > 0 ? 1 : -1, window.innerHeight) !== null);
      }
      if (!touch.claimed) return;
      if (event.cancelable) event.preventDefault();
      if (touch.done || frame || Math.abs(dy) < 36) return;
      const to = next(dy > 0 ? 1 : -1, window.innerHeight);
      if (to !== null) travel(to);
      touch.done = true;
    },
    { passive: false },
  );

  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || outside(event.target)) return;
    // Space and arrows keep their own meaning on controls.
    if (event.target instanceof Element && event.target.closest("input, textarea, select, button, a")) return;
    const down = event.key === "ArrowDown" || event.key === "PageDown" || (event.key === " " && !event.shiftKey);
    const up = event.key === "ArrowUp" || event.key === "PageUp" || (event.key === " " && event.shiftKey);
    if (!down && !up) return;
    if (frame) return event.preventDefault();
    const to = next(down ? 1 : -1, window.innerHeight);
    if (to === null) return;
    event.preventDefault();
    travel(to);
  });

  // Anything that moves the page on purpose ends a trip in progress.
  document.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a, button")) stop();
  });

  skip.addEventListener("click", (event) => {
    event.preventDefault();
    stop();
    document.getElementById("colecao")?.scrollIntoView({ behavior: "instant", block: "start" });
  });

  // Offered while there is story left to skip; the close has its own link.
  const offer = () => {
    const all = stops();
    skip.classList.toggle("is-offered", window.scrollY > all[1] * 0.6 && window.scrollY < all[all.length - 2] + 4);
  };
  window.addEventListener("scroll", offer, { passive: true });
  window.addEventListener("resize", offer);
  offer();
}
