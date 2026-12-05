import { layoutFor, type Variant } from "./collection/layout";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const VARIANTS: Variant[] = ["feature", "side", "third", "half", "wide"];

/*
 * Filtering by routine step, and the collection's scroll-linked depth.
 * The markup comes from the data at build time (collection/render.ts).
 */
export function initCollection() {
  const section = document.getElementById("colecao");
  const grid = section?.querySelector<HTMLElement>("[data-collection-grid]");
  if (!section || !grid) return;
  const cards = () => Array.from(grid.querySelectorAll<HTMLElement>("[data-product]"));
  const filters = Array.from(section.querySelectorAll<HTMLButtonElement>("[data-filter]"));
  const count = section.querySelector<HTMLElement>("[data-collection-count]")!;

  /** Re-deals the editorial rhythm over the cards that are shown. */
  const relayout = () => {
    const shown = cards().filter((c) => !c.hidden);
    const slots = layoutFor(shown.length);
    shown.forEach((card, i) => {
      VARIANTS.forEach((v) => card.classList.toggle("product--" + v, v === slots[i].variant));
      card.classList.toggle("is-flipped", slots[i].flip);
    });
    count.textContent = shown.length === 1 ? "1 produto" : `${shown.length} produtos`;
  };

  filters.forEach((button) => {
    button.addEventListener("click", () => {
      const step = button.dataset.filter!;
      filters.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      cards().forEach((card) => {
        const show = !step || card.dataset.step === step;
        const was = !card.hidden;
        card.hidden = !show;
        // Cards that come back rise in; the rest re-settle in place.
        if (show && !was && !REDUCED_MOTION) {
          card.classList.remove("is-entering");
          void card.offsetWidth;
          card.classList.add("is-entering");
        }
      });
      relayout();
      // On a phone the filters scroll sideways: bring the chosen one into view.
      const rail = button.parentElement!;
      const left = button.offsetLeft - rail.offsetLeft - 24;
      rail.scrollTo({ left, behavior: REDUCED_MOTION ? "auto" : "smooth" });
      // Keep the filters in view when the list gets shorter.
      if (section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
    });
  });

  // The story's closing shelf links to the cards: a filter must not hide the
  // one asked for.
  document.querySelectorAll<HTMLAnchorElement>("[data-product-link]").forEach((link) =>
    link.addEventListener("click", () => {
      const card = document.getElementById(link.hash.slice(1));
      if (card?.hidden) filters.find((b) => !b.dataset.filter)?.click();
    }),
  );

  // Tells the CSS which edge of the filter rail has more to show.
  const rail = filters[0]?.parentElement;
  if (rail) {
    const edges = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      rail.dataset.at = max < 2 ? "none" : rail.scrollLeft < 2 ? "start" : rail.scrollLeft > max - 2 ? "end" : "middle";
    };
    rail.addEventListener("scroll", edges, { passive: true });
    window.addEventListener("resize", edges);
    edges();
  }

  // Exposed for checking the layout with more cards than exist today.
  (section as HTMLElement & { relayout?: () => void }).relayout = relayout;

  // The depth effect is for large screens: on phones it would only cost
  // frames while scrolling, so cards keep their entrance and stay still.
  if (REDUCED_MOTION || window.matchMedia("(max-width: 820px), (pointer: coarse)").matches) return;

  /*
   * Depth: as a card crosses the viewport, its package drifts a little
   * against the page and its large number drifts the other way. Only cards
   * on screen are updated, once per frame, with a single custom property.
   */
  const visible = new Set<HTMLElement>();
  let frame = 0;
  const update = () => {
    frame = 0;
    const vh = window.innerHeight;
    visible.forEach((card) => {
      const r = card.getBoundingClientRect();
      const drift = ((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)) || 0;
      card.style.setProperty("--drift", Math.max(-1, Math.min(1, drift)).toFixed(3));
    });
  };
  const schedule = () => {
    if (!frame && visible.size) frame = requestAnimationFrame(update);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const card = e.target as HTMLElement;
      if (e.isIntersecting) visible.add(card);
      else visible.delete(card);
    });
    schedule();
  });
  cards().forEach((card) => io.observe(card));
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
}
