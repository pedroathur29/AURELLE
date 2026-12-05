import { ScrollTrigger } from "gsap/ScrollTrigger";
import gsap from "gsap";
import type { OrbScene } from "./orb/scene";
import { createGrounds } from "./grounds";
import { passage, smooth, wordsAt } from "./storyTimeline";

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plain stacked story: reduced motion, or no WebGL. */
export function useStaticStory(stage: HTMLElement) {
  document.documentElement.classList.add("is-static");
  stage.style.transform = stage.style.visibility = "";
  document
    .querySelectorAll<HTMLElement>(".hero__content, .act__copy > *, .act__note, .finale__title, .shelf__plinth, .finale__cta, [data-finale]")
    .forEach((el) => el.removeAttribute("style"));
  ScrollTrigger.refresh();
}

const isStatic = () => document.documentElement.classList.contains("is-static");

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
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
  const acts = Array.from(story.querySelectorAll<HTMLElement>("[data-act]")).map((el) => ({
    el,
    words: Array.from(el.querySelector<HTMLElement>(".act__copy")!.children) as HTMLElement[],
    note: el.querySelector<HTMLElement>("[data-note]"),
    leader: el.querySelector<SVGLineElement>("[data-leader] line"),
    dot: el.querySelector<SVGCircleElement>("[data-leader] circle"),
  }));
  const finale = story.querySelector<HTMLElement>("[data-finale]")!;
  const closing = [
    finale.querySelector<HTMLElement>(".finale__title")!,
    finale.querySelector<HTMLElement>(".finale__cta")!,
  ];
  // The plinths are built step by step, from the lowest up.
  const plinths = Array.from(finale.querySelectorAll<HTMLElement>(".shelf__plinth"));
  const grounds = createGrounds(stage);
  const heroContent = document.querySelector<HTMLElement>(".hero__content")!;
  let orb: OrbScene | null = null;
  let frame = 0;
  // The page eases towards the scroll position with the same damping as the
  // 3D symbol, so words, photographs and symbol glide as one.
  let shown = window.scrollY;
  let last = 0;
  let start = 1;
  let length = 1;
  let stageHeight = window.innerHeight;

  if (REDUCED_MOTION) useStaticStory(stage);

  const measure = () => {
    start = Math.max(1, story.offsetTop);
    length = Math.max(1, story.offsetHeight - sticky.offsetHeight);
    stageHeight = stage.offsetHeight;
    grounds.measure();
  };

  /*
   * Each act's words move their own way: sliding in from the side the
   * package leaves free, falling like a drop, or surfacing from below.
   * [x, y] in pixels, per line, at the start of the entrance.
   */
  const FROM: [number, number][][] = [
    [[-60, 0], [-40, 0], [-24, 0]],
    [[60, 0], [40, 0], [24, 0]],
    [[0, -44], [0, 28], [0, 20]],
    [[0, 56], [36, 0], [24, 0]],
  ];

  const move = (el: HTMLElement, shown: number, x: number, y: number) => {
    el.style.opacity = shown.toFixed(3);
    el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
  };

  const update = (now = performance.now()) => {
    frame = 0;
    const target = window.scrollY;
    // The first frame after a pause steps as if one frame had passed.
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    shown += (target - shown) * (REDUCED_MOTION ? 1 : 1 - Math.exp(-dt * 9));
    if (Math.abs(target - shown) < 0.5) shown = target;
    else frame = requestAnimationFrame(update);
    if (shown === target) last = 0;
    const y = shown;
    const h = clamp(y / start);
    const p = clamp((y - start) / length);

    if (!isStatic()) {
      // Opacity only, so screen readers can always read the narrative.
      acts.forEach(({ words, note, leader, dot }, i) => {
        const { enter, leave } = wordsAt(i, h, p);
        // The callout draws its line from the label to the part it names.
        const drawn = smooth(0.35, 1, enter) * (1 - leave);
        if (note) note.style.opacity = drawn.toFixed(3);
        if (leader) leader.style.strokeDashoffset = (1 - drawn).toFixed(3);
        if (dot) dot.style.opacity = smooth(0.85, 1, drawn).toFixed(3);
        words.forEach((line, n) => {
          const t = smooth(n * 0.18, n * 0.18 + 0.64, enter);
          const [x, dy] = FROM[i][n];
          move(line, t * (1 - leave), x * (1 - t), dy * (1 - t) - leave * 12);
        });
      });

      const close = wordsAt(4, h, p).enter;
      closing.forEach((el, n) => {
        const t = smooth(n * 0.08, n * 0.08 + 0.55, close);
        move(el, t, 0, (1 - t) * 18);
      });
      plinths.forEach((el, n) => {
        const t = smooth(n * 0.1, n * 0.1 + 0.5, close);
        el.style.opacity = smooth(0, 0.3, t).toFixed(3);
        el.style.transform = "translate3d(0," + ((1 - t) * 100).toFixed(1) + "%,0)";
      });
      // Not clickable until it can be seen.
      finale.style.pointerEvents = passage(3, p) > 0.9 ? "auto" : "";

      grounds.paint(h, p);

      heroContent.style.opacity = (1 - ramp(0.08, 0.55, h)).toFixed(3);
      heroContent.style.transform = "translate3d(0," + (-h * 60).toFixed(1) + "px,0)";

      // Once the story ends, the orb scrolls away together with its panel.
      // Follows the real scroll, not the eased one: it moves with the page.
      const past = Math.max(0, target - start - length);
      stage.style.transform = "translate3d(0, " + -past + "px, 0)";
      stage.style.visibility = past > stageHeight ? "hidden" : "visible";
    }

    // The symbol damps on its own, at the same rate.
    orb?.setTimeline(
      REDUCED_MOTION ? 0 : clamp(target / start),
      REDUCED_MOTION ? 0 : clamp((target - start) / length),
    );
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

  // Keyboard users can Tab to the closing link before reaching it by
  // scrolling: bring the close into view when it receives focus.
  finale.addEventListener("focusin", () => {
    if (isStatic()) return;
    window.scrollTo({ top: start + length, behavior: "instant" });
  });
  measure();
  update();
  document.fonts?.ready.then(() => {
    measure();
    schedule();
  });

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
