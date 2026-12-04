import { ScrollTrigger } from "gsap/ScrollTrigger";
import gsap from "gsap";
import type { OrbScene } from "./orb/scene";

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plain stacked story: reduced motion, or no WebGL. */
export function useStaticStory(stage: HTMLElement) {
  document.documentElement.classList.add("is-static");
  stage.style.transform = stage.style.visibility = "";
  document
    .querySelectorAll<HTMLElement>(
      ".hero__content, .story__beat, .story__beat *, [data-depth], [data-horizon], [data-product-act], [data-product-act] *",
    )
    .forEach((el) => el.removeAttribute("style"));
  ScrollTrigger.refresh();
}

const isStatic = () => document.documentElement.classList.contains("is-static");

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** One span per word, so a headline can arrive word by word. */
function splitWords(line: HTMLElement) {
  const words = line.textContent!.trim().split(/\s+/);
  const spans = words.map((word) => {
    const span = document.createElement("span");
    span.className = "word";
    span.textContent = word;
    return span;
  });
  line.replaceChildren(...spans.flatMap((span, i) => (i ? [" ", span] : [span])));
  return spans;
}

/*
 * Product entrances on one timeline t: -1..0 is the hero scrolling away,
 * 0..1 is the story. [enter from, enter to, leave from, leave to, depth]:
 * nearer layers (higher depth) travel further for the same scroll.
 */
const PRODUCT_TIMING: Record<string, number[]> = {
  gel: [-0.3, 0.06, 0.16, 0.3, 1],
  serum: [0.36, 0.5, 0.58, 0.7, 1.2],
  hidratante: [0.72, 0.86, 9, 10, 0.8],
  protetor: [0.76, 0.9, 9, 10, 0.8],
};

/**
 * Native scrolling plus a sticky panel: nothing is pinned or snapped. Every
 * value is a pure function of the scroll position, so it reverses cleanly.
 * Only transform, opacity and a few paint-only custom properties change per
 * frame; measurements are taken on resize, never while scrolling.
 */
export function initScrollytelling(stage: HTMLElement) {
  const story = document.getElementById("story")!;
  const sticky = story.querySelector<HTMLElement>(".story__sticky")!;
  const beats = Array.from(story.querySelectorAll<HTMLElement>(".story__beat")).map((el) => ({
    el,
    words: splitWords(el.querySelector<HTMLElement>(".story__title")!),
    after: Array.from(el.querySelectorAll<HTMLElement>(".story__title ~ *")),
  }));
  const products = Array.from(story.querySelectorAll<HTMLElement>("[data-product-act]")).map((el) => {
    const id = /story__product--(\w+)/.exec(el.className)![1];
    return {
      el,
      frame: el.querySelector<HTMLElement>(".story__frame")!,
      photo: el.querySelector<HTMLElement>("img")!,
      caption: el.querySelector<HTMLElement>("figcaption")!,
      timing: PRODUCT_TIMING[id],
    };
  });
  const depth = Array.from(story.querySelectorAll<HTMLElement>("[data-depth]"));
  const horizon = story.querySelector<HTMLElement>("[data-horizon]")!;
  const scenes = Array.from(stage.querySelectorAll<HTMLElement>("[data-scene]"));
  const heroContent = document.querySelector<HTMLElement>(".hero__content")!;
  let orb: OrbScene | null = null;
  let frame = 0;
  let start = 1;
  let length = 1;
  let vh = window.innerHeight;
  let stageHeight = vh;

  if (REDUCED_MOTION) useStaticStory(stage);

  const measure = () => {
    start = Math.max(1, story.offsetTop);
    length = Math.max(1, story.offsetHeight - sticky.offsetHeight);
    vh = window.innerHeight;
    stageHeight = stage.offsetHeight;
  };

  const rise = (el: HTMLElement, t: number, distance: number) => {
    el.style.opacity = t.toFixed(3);
    el.style.transform = "translate3d(0," + ((1 - t) * distance).toFixed(1) + "px,0)";
  };

  /** Background graphics of each act: fade, line drawing, turn, convergence. */
  const paint = (scene: HTMLElement, opacity: number, draw: number, turn: number) => {
    scene.style.opacity = opacity.toFixed(3);
    scene.style.visibility = opacity > 0.01 ? "visible" : "hidden";
    scene.style.setProperty("--draw", draw.toFixed(3));
    scene.style.setProperty("--turn", turn.toFixed(3));
  };

  const update = () => {
    frame = 0;
    const y = window.scrollY;
    const h = clamp(y / start);
    const p = clamp((y - start) / length);

    if (!isStatic()) {
      // [fade-in from, fade-in to, fade-out from, fade-out to]
      const windows = [
        [-1, -0.5, 0.17, 0.26],
        [0.27, 0.36, 0.6, 0.68],
        [0.72, 0.8, 2, 3],
      ];
      beats.forEach(({ el, words, after }, i) => {
        const [a, b, c, d] = windows[i];
        const enter = i === 0 ? ramp(0.55, 1, h) : ramp(a, b + 0.03, p);
        const leave = ramp(c, d, p);
        const opacity = ramp(0, 0.3, enter) * (1 - leave);
        // Opacity only, so screen readers can always read the narrative.
        el.style.opacity = opacity.toFixed(3);
        el.style.pointerEvents = opacity > 0.5 ? "" : "none";
        el.style.setProperty("--shift", (-leave * 48).toFixed(1) + "px");
        words.forEach((word, w) => rise(word, ramp(w * 0.16, w * 0.16 + 0.52, enter), 30));
        after.forEach((node, n) => rise(node, ramp(0.4 + n * 0.15, 0.85 + n * 0.15, enter), 18));
      });

      // One timeline across hero and story for the products.
      const t = h < 1 ? h - 1 : p;
      products.forEach(({ el, frame: box, photo, caption, timing }) => {
        const [a, b, c, d, near] = timing;
        const enter = ramp(a, b, t);
        const leave = ramp(c, d, t);
        const shown = enter * (1 - leave);
        el.style.visibility = shown > 0.002 ? "visible" : "hidden";
        if (shown <= 0.002) return;
        // Arrive from below, drift while on stage, leave upwards: faster
        // than the page, so the photographs read as the nearest layer.
        const drift = (t - b) * -0.22;
        const travel = ((1 - enter) * 0.42 + drift - leave * 0.4) * vh * near;
        el.style.opacity = (ramp(0, 0.35, enter) * (1 - leave)).toFixed(3);
        el.style.transform = "translate3d(0," + travel.toFixed(1) + "px,0)";
        const wipe = 1 - ramp(0.1, 0.9, enter);
        box.style.transform = "translate3d(0," + (wipe * 100).toFixed(2) + "%,0)";
        photo.style.transform =
          "translate3d(0," + (-wipe * 100).toFixed(2) + "%,0) scale(" + (1 + 0.18 * (1 - enter)).toFixed(3) + ")";
        caption.style.opacity = ramp(0.75, 1, enter).toFixed(3);
      });

      const [nature, science, balance] = scenes;
      paint(
        nature,
        ramp(0.5, 1, h) * (1 - ramp(0.2, 0.34, p)),
        ramp(0.45, 1, h) * 0.75 + ramp(0, 0.2, p) * 0.25,
        p,
      );
      paint(science, ramp(0.24, 0.36, p) * (1 - ramp(0.58, 0.68, p)), ramp(0.26, 0.46, p), p);
      paint(balance, ramp(0.64, 0.78, p), ramp(0.66, 0.9, p), ramp(0.64, 0.92, p));

      // Foreground motes move faster than the page: the nearest layer.
      depth.forEach((mote) => {
        const speed = Number(mote.dataset.depth);
        mote.style.opacity = (ramp(0.6, 1, h) * (1 - ramp(0.82, 0.95, p))).toFixed(3);
        mote.style.transform = "translate3d(0," + ((0.5 - p) * speed * vh).toFixed(1) + "px,0)";
      });

      // The collection's ground rises into the last act and carries on below.
      const tide = ramp(0.84, 0.98, p);
      horizon.style.transform = "translate3d(0," + ((1 - tide) * 105).toFixed(1) + "%,0)";
      horizon.style.visibility = tide > 0 ? "visible" : "hidden";

      heroContent.style.opacity = (1 - ramp(0.08, 0.55, h)).toFixed(3);
      heroContent.style.transform = "translate3d(0," + (-h * 60).toFixed(1) + "px,0)";

      // Once the story ends, the orb scrolls away together with its panel.
      const past = Math.max(0, y - start - length);
      stage.style.transform = "translate3d(0, " + -past + "px, 0)";
      stage.style.visibility = past > stageHeight ? "hidden" : "visible";
    }

    orb?.setTimeline(REDUCED_MOTION ? 0 : h, REDUCED_MOTION ? 0 : p);
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", () => {
    measure();
    schedule();
  });
  // Fonts and images can still move the story after the first paint.
  new ResizeObserver(() => {
    measure();
    schedule();
  }).observe(document.body);

  // Keyboard users can Tab to the last act's link before reaching it by
  // scrolling: bring that act into view when it receives focus.
  beats[2].el.addEventListener("focusin", () => {
    if (isStatic()) return;
    window.scrollTo({ top: start + length, behavior: "instant" });
  });
  measure();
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
