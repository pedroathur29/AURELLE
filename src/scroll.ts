import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { OrbScene } from "./orb/scene";

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initScrollytelling(orb: OrbScene, stage: HTMLElement) {
  const hero = document.getElementById("hero")!;
  const story = document.getElementById("story")!;
  const essence = document.getElementById("essencia")!;
  const beats = Array.from(story.querySelectorAll<HTMLElement>(".story__beat"));

  // The orb stage stays visible from the top of the hero through the end of
  // the scrollytelling beat, then fades away as the page continues.
  const showStage = () => stage.classList.add("is-visible");
  const hideStage = () => stage.classList.remove("is-visible");
  ScrollTrigger.create({
    trigger: hero,
    start: "top top",
    endTrigger: story,
    end: "bottom bottom",
    onEnter: showStage,
    onLeave: hideStage,
    onEnterBack: showStage,
    onLeaveBack: hideStage,
  });
  showStage();

  if (REDUCED_MOTION) {
    // No pinning, no scroll-linked camera motion: beats simply reveal as the
    // visitor reaches them, so the narrative stays readable without relying
    // on continuous animation.
    beats.forEach((beat) => {
      ScrollTrigger.create({
        trigger: beat,
        start: "top 70%",
        onEnter: () => beat.classList.add("is-active"),
      });
    });
    return;
  }

  ScrollTrigger.create({
    trigger: story,
    start: "top top",
    end: "bottom bottom",
    scrub: 0.6,
    onUpdate: (self) => {
      orb.setScrollProgress(self.progress);
      const beatIndex = Math.min(beats.length - 1, Math.floor(self.progress * beats.length));
      beats.forEach((beat, i) => beat.classList.toggle("is-active", i === beatIndex));
    },
    onLeaveBack: () => beats.forEach((b) => b.classList.remove("is-active")),
  });

  ScrollTrigger.create({
    trigger: essence,
    start: "top bottom",
    onEnter: () => orb.setScrollProgress(1),
  });
}

export function initHeaderScroll() {
  const header = document.querySelector<HTMLElement>("[data-header]")!;
  ScrollTrigger.create({
    start: 40,
    end: 99999,
    onUpdate: (self) => header.classList.toggle("is-scrolled", self.scroll() > 40),
  });
}

export function initLayoutSync(orb: OrbScene) {
  const mq = window.matchMedia("(min-width: 901px)");
  const sync = () => orb.setLayout(mq.matches);
  sync();
  mq.addEventListener("change", sync);
}
