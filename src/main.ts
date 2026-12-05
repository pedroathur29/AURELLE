import "./style.css";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { initScrollytelling, initHeaderScroll, useStaticStory } from "./scroll";
import { initReveal } from "./reveal";
import { initNav } from "./nav";
import { initProducts } from "./products";
import { initNewsletter } from "./newsletter";
import { initRoutine } from "./routine";
import { initCollection } from "./collection";
import { initEssence } from "./essence";

initNav();
initProducts();
initCollection();
initEssence();
initRoutine();
initNewsletter();
initHeaderScroll();
initReveal();

document.querySelector("[data-year]")!.textContent = String(new Date().getFullYear());

const canvas = document.getElementById("orb-canvas") as HTMLCanvasElement;
const stage = document.getElementById("orb-stage") as HTMLElement;
// The text sequence runs right away; the orb joins when its chunk arrives.
const attachOrb = initScrollytelling(stage);

// No WebGL (or it fails): the reference photograph stands in for the model.
const showPhoto = () => {
  canvas.remove();
  stage.classList.add("is-fallback");
  // Without the 3D model the long sequence has nothing to show.
  useStaticStory(stage);
};

// Three.js is the heaviest dependency on this page: load it in its own chunk
// after the first paint instead of blocking initial render.
import("./orb/scene")
  .then(({ createOrbScene }) => {
    const orb = createOrbScene(canvas);
    attachOrb(orb);
    canvas.addEventListener("webglcontextlost", () => {
      orb.destroy();
      showPhoto();
    });
    // Without the product models the story has nothing to turn: go still.
    canvas.addEventListener("productsfailed", () => {
      orb.destroy();
      showPhoto();
    });
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  })
  .catch(showPhoto);

window.addEventListener("load", () => ScrollTrigger.refresh());
