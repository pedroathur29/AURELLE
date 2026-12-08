import type { OrbScene } from "./orb/scene";
import { createGrounds } from "./grounds";
import { holdAt, passage, stationAt, wordsAt, smooth, travel, pipetteOut, pace, unpace } from "./storyTimeline";
import { measureStage } from "./storyStage";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plain stacked story: reduced motion, or no WebGL. */
export function useStaticStory(stage: HTMLElement) {
  document.documentElement.classList.add("is-static");
  document.documentElement.classList.remove("header-dark", "hero-night", "story-live");
  stage.style.transform = stage.style.visibility = "";
  document
    .querySelectorAll<HTMLElement>("[data-rail], .hero__content, .act__copy > *, .finale__title, .finale__cta, [data-finale]")
    .forEach((el) => el.removeAttribute("style"));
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
  const acts = Array.from(story.querySelectorAll<HTMLElement>("[data-act] .act__copy"), (el) => Array.from(el.children) as HTMLElement[]);
  const finale = story.querySelector<HTMLElement>("[data-finale]")!;
  const closing = [
    finale.querySelector<HTMLElement>(".finale__title")!,
    finale.querySelector<HTMLElement>(".finale__cta")!,
  ];
  // Each gesture's material call-outs, and where on screen each points.
  const specs = Array.from(story.querySelectorAll<HTMLElement>("[data-act]"), (act) =>
    Array.from(act.querySelectorAll<HTMLElement>(".spec")).map((el) => ({
      el,
      line: el.querySelector("i") as HTMLElement,
      label: el.querySelector("span") as HTMLElement,
      at: (el.dataset.at ?? "0.5,0.5").split(",").map(Number),
    })),
  );
  const rail = story.querySelector<HTMLElement>("[data-rail]")!;
  const railFill = rail.querySelector<HTMLElement>("[data-rail-fill]")!;
  const stations = Array.from(rail.querySelectorAll<HTMLButtonElement>("[data-station]"));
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
  else document.documentElement.classList.add("story-live");

  const measure = () => {
    start = Math.max(1, story.offsetTop);
    length = Math.max(1, story.offsetHeight - sticky.offsetHeight);
    stageHeight = stage.offsetHeight;
    grounds.measure();
    const boxes = measureStage();
    specs.forEach((list, i) => {
      const slot = boxes?.slots[i];
      if (!slot) return;
      list.forEach(({ el, at }) => {
        el.style.left = (slot.x + slot.w * at[0]).toFixed(1) + "px";
        el.style.top = (slot.y + slot.h * at[1]).toFixed(1) + "px";
      });
    });
  };

  /*
   * Each act's words travel their own way, as part of the scene: carried in on
   * the water, falling like the drop, surfacing through the cream, sliding with
   * the light. [x, y] as shares of the screen: where they come from, where they
   * go.
   */
  const PATHS: { from: [number, number]; to: [number, number] }[] = [
    { from: [0, 0.1], to: [0, -0.14] },
    { from: [0, -0.2], to: [0, -0.16] },
    { from: [0, 0.18], to: [0, -0.18] },
    { from: [0.14, 0], to: [0, -0.12] },
    { from: [0, 0.14], to: [0, -0.14] },
  ];

  // Which station fills the screen, for the rail and for ink colour.
  let current = -1;
  const setStation = (n: number) => {
    if (n === current) return;
    current = n;
    stations.forEach((b, i) => (i === n ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    sticky.dataset.tone = n === 1 || n === 4 ? "dark" : "light";
  };
  stations.forEach((button, i) =>
    button.addEventListener("click", () => {
      window.scrollTo({ top: start + length * unpace(stationAt(i)), behavior: "smooth" });
    }),
  );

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
    shown += (target - shown) * (REDUCED_MOTION ? 1 : 1 - Math.exp(-dt * 7.5));
    if (Math.abs(target - shown) < 0.5) shown = target;
    else frame = requestAnimationFrame(update);
    if (shown === target) last = 0;
    const y = shown;
    const h = clamp(y / start);
    const p = pace((y - start) / length);

    if (!isStatic()) {
      // Opacity only, so screen readers can always read the narrative.
      const w = sticky.clientWidth;
      acts.forEach((words, i) => {
        const { enter, leave } = wordsAt(i, h, p);
        const { from, to } = PATHS[i];
        words.forEach((line, n) => {
          const t = smooth(n * 0.16, n * 0.16 + 0.68, enter);
          const gone = smooth(n * 0.08, n * 0.08 + 0.84, leave);
          const deep = 1 + n * 0.35;
          const x = (from[0] * (1 - t) + to[0] * gone) * w * deep;
          const y = (from[1] * (1 - t) + to[1] * gone) * stageHeight * deep;
          move(line, t * (1 - gone), x, y);
        });
      });

      // While a package holds, its materials are pointed out one after the
      // other: the point, then the hairline drawn out, then the name.
      specs.forEach((list, i) => {
        // The serum's step back: its pipette leaves the bottle, so nothing is
        // pointed out over the drop.
        const clear = i === 1 && !REDUCED_MOTION ? 1 - pipetteOut(p) : 1;
        const shown = smooth(0.3, 0.9, holdAt(i, p).gesture) * wordsAt(i, h, p).enter * clear;
        list.forEach(({ el, line, label }, n) => {
          const t = smooth(n * 0.25, n * 0.25 + 0.75, shown);
          el.style.opacity = Math.min(1, t * 4).toFixed(3);
          line.style.transform = `scaleX(${smooth(0.1, 0.6, t).toFixed(3)})`;
          label.style.opacity = smooth(0.5, 1, t).toFixed(3);
        });
      });

      const close = wordsAt(5, h, p).enter;
      closing.forEach((el, n) => {
        const t = smooth(n * 0.08, n * 0.08 + 0.55, close);
        move(el, t, 0, (1 - t) * 28);
      });

      // The rail: present through the four gestures, filling as they pass.
      let station = 0;
      for (let i = 0; i < 5; i++) if (passage(i, p) > 0.5) station = i + 1;
      setStation(station);
      const present = smooth(0.8, 1, h) * (1 - smooth(0.2, 0.6, passage(3, p)));
      rail.style.opacity = present.toFixed(3);
      rail.style.visibility = present > 0.01 ? "visible" : "hidden";
      railFill.style.transform = `scaleX(${smooth(-0.04, 0.66, p).toFixed(4)})`;

      // Not clickable until it can be seen.
      finale.style.pointerEvents = passage(4, p) > 0.9 ? "auto" : "";

      grounds.paint(h, p);

      // The header takes the tone of the ground that has reached it.
      const dusk = travel(3, p) > 0.78 && passage(4, p) < 0.92;
      const bench = smooth(0.36, 0.9, passage(0, p)) > 0.7 && travel(1, p) < 0.8;
      // The opening is night: its words and the header take the light tone.
      const night = h < 0.5;
      document.documentElement.classList.toggle("hero-night", night);
      document.documentElement.classList.toggle("header-dark", night || ((bench || dusk) && target < start + length + 40));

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
      REDUCED_MOTION ? 0 : pace((target - start) / length),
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
  const update = () => header.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", update, { passive: true });
  update();
}
