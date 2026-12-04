import { ScrollTrigger } from "gsap/ScrollTrigger";
import gsap from "gsap";
import type { OrbScene } from "./orb/scene";

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Builds the story's product row from the cards, so there is one source. */
function mountStoryProducts(target: HTMLElement) {
  document.querySelectorAll<HTMLImageElement>("#colecao .product__art img").forEach((image) => {
    const copy = image.cloneNode(true) as HTMLImageElement;
    copy.loading = "eager";
    target.append(copy);
  });
}

/**
 * Native scrolling plus a sticky panel: nothing is pinned or snapped. Every
 * value is a pure function of the scroll position, so it reverses cleanly.
 */
export function initScrollytelling(stage: HTMLElement) {
  const story = document.getElementById("story")!;
  const sticky = story.querySelector<HTMLElement>(".story__sticky")!;
  const beats = Array.from(story.querySelectorAll<HTMLElement>(".story__beat"));
  const products = story.querySelector<HTMLElement>("[data-story-products]")!;
  const heroContent = document.querySelector<HTMLElement>(".hero__content")!;
  let orb: OrbScene | null = null;
  let frame = 0;

  mountStoryProducts(products);
  const items = Array.from(products.querySelectorAll<HTMLElement>("img"));

  const show = (el: HTMLElement, opacity: number, shift: number) => {
    el.style.opacity = opacity.toFixed(3);
    el.style.visibility = opacity > 0.01 ? "visible" : "hidden";
    el.style.setProperty("--shift", shift.toFixed(1) + "px");
  };

  const update = () => {
    frame = 0;
    const y = window.scrollY;
    const start = story.offsetTop;
    const length = Math.max(1, story.offsetHeight - sticky.offsetHeight);
    const h = clamp(y / start);
    const p = clamp((y - start) / length);

    if (!REDUCED_MOTION) {
      // [fade-in from, fade-in to, fade-out from, fade-out to]
      const windows = [
        [-1, -0.5, 0.18, 0.27],
        [0.32, 0.42, 0.6, 0.69],
        [0.81, 0.89, 2, 3],
      ];
      beats.forEach((beat, i) => {
        const [a, b, c, d] = windows[i];
        let enter = ramp(a, b, p);
        if (i === 0) enter = ramp(0.55, 1, h);
        const leave = ramp(c, d, p);
        show(beat, enter * (1 - leave), (1 - enter) * 28 - leave * 28);
      });
      // The row arrives one product after another.
      products.style.visibility = p > 0.75 ? "visible" : "hidden";
      items.forEach((item, i) => {
        const arrive = ramp(0.76 + i * 0.03, 0.86 + i * 0.03, p);
        item.style.opacity = arrive.toFixed(3);
        item.style.translate = "0 " + ((1 - arrive) * 90).toFixed(1) + "px";
      });

      heroContent.style.opacity = (1 - ramp(0.08, 0.55, h)).toFixed(3);
      heroContent.style.translate = "0 " + (-h * 60).toFixed(1) + "px";

      // Once the story ends, the orb scrolls away together with its panel.
      const past = Math.max(0, y - start - length);
      stage.style.transform = "translate3d(0, " + -past + "px, 0)";
      stage.style.visibility = past > stage.offsetHeight ? "hidden" : "visible";
    }

    orb?.setTimeline(REDUCED_MOTION ? 0 : h, REDUCED_MOTION ? 0 : p);
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  update();

  return (scene: OrbScene) => {
    orb = scene;
    update();
    stage.classList.add("is-visible");
  };
}

export function initHeaderScroll() {
  const header = document.querySelector<HTMLElement>("[data-header]")!;
  ScrollTrigger.create({
    start: 40,
    end: 99999,
    onUpdate: (self) => header.classList.toggle("is-scrolled", self.scroll() > 40),
  });
}
