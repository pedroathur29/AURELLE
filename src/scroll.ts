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
    .querySelectorAll<HTMLElement>(".hero__content, .story__beat, .story__beat *, [data-depth], [data-horizon]")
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

/**
 * Native scrolling plus a sticky panel: nothing is pinned or snapped. Every
 * value is a pure function of the scroll position, so it reverses cleanly.
 */
export function initScrollytelling(stage: HTMLElement) {
  const story = document.getElementById("story")!;
  const sticky = story.querySelector<HTMLElement>(".story__sticky")!;
  const beats = Array.from(story.querySelectorAll<HTMLElement>(".story__beat")).map((el) => ({
    el,
    words: splitWords(el.querySelector<HTMLElement>(".story__title")!),
    after: Array.from(el.querySelectorAll<HTMLElement>(".story__title ~ *")),
  }));
  const depth = Array.from(story.querySelectorAll<HTMLElement>("[data-depth]"));
  const horizon = story.querySelector<HTMLElement>("[data-horizon]")!;
  const scenes = Array.from(stage.querySelectorAll<HTMLElement>("[data-scene]"));
  const heroContent = document.querySelector<HTMLElement>(".hero__content")!;
  let orb: OrbScene | null = null;
  let frame = 0;

  if (REDUCED_MOTION) useStaticStory(stage);

  const rise = (el: HTMLElement, t: number, distance: number) => {
    el.style.opacity = t.toFixed(3);
    el.style.translate = "0 " + ((1 - t) * distance).toFixed(1) + "px";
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
    const start = story.offsetTop;
    const length = Math.max(1, story.offsetHeight - sticky.offsetHeight);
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
        el.style.setProperty("--shift", (-leave * 36).toFixed(1) + "px");
        words.forEach((word, w) => rise(word, ramp(w * 0.16, w * 0.16 + 0.52, enter), 26));
        after.forEach((node, n) => rise(node, ramp(0.4 + n * 0.15, 0.85 + n * 0.15, enter), 18));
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
        mote.style.translate = "0 " + ((0.5 - p) * speed * window.innerHeight).toFixed(1) + "px";
      });

      // The collection's ground rises into the last act and carries on below.
      const tide = ramp(0.8, 0.97, p);
      horizon.style.translate = "0 " + ((1 - tide) * 105).toFixed(1) + "%";
      horizon.style.visibility = tide > 0 ? "visible" : "hidden";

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

  // Keyboard users can Tab to the last act's link before reaching it by
  // scrolling: bring that act into view when it receives focus.
  beats[2].el.addEventListener("focusin", () => {
    if (isStatic()) return;
    const end = story.offsetTop + story.offsetHeight - sticky.offsetHeight;
    window.scrollTo({ top: end, behavior: "instant" });
  });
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
