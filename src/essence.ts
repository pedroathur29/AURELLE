const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * Nature and science meet: as the essence section rises into view, its two
 * rings (and the two words beside them) slide together into the brand's
 * paired rings. One custom property, --meet from 0 to 1, written only while
 * the section is on screen. Reduced motion shows them already together.
 */
export function initEssence() {
  const section = document.querySelector<HTMLElement>("[data-essence]");
  if (!section) return;
  if (REDUCED_MOTION) {
    section.style.setProperty("--meet", "1");
    return;
  }
  let frame = 0;
  let onScreen = false;
  const update = () => {
    frame = 0;
    const r = section.getBoundingClientRect();
    const vh = window.innerHeight;
    // 0 when the section's top enters, 1 once it has climbed to 30% of the view.
    const t = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.7)));
    const eased = t * t * (3 - 2 * t);
    section.style.setProperty("--meet", eased.toFixed(3));
  };
  const schedule = () => {
    if (onScreen && !frame) frame = requestAnimationFrame(update);
  };
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    schedule();
  }).observe(section);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
}
