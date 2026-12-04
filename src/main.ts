import "./style.css";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { initScrollytelling, initHeaderScroll, initLayoutSync } from "./scroll";
import { initNav } from "./nav";
import { initProducts } from "./products";
import { initNewsletter } from "./newsletter";

initNav();
initProducts();
initNewsletter();
initHeaderScroll();

const canvas = document.getElementById("orb-canvas") as HTMLCanvasElement;
const stage = document.getElementById("orb-stage") as HTMLElement;

if (canvas && "WebGLRenderingContext" in window) {
  // Three.js is the heaviest dependency on this page: load it in its own
  // chunk after the first paint instead of blocking initial render.
  import("./orb/scene").then(({ createOrbScene }) => {
    const orb = createOrbScene(canvas);
    initScrollytelling(orb, stage);
    initLayoutSync(orb);
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  });
} else {
  // No WebGL: keep the brand narrative readable without the 3D symbol.
  stage.remove();
}

window.addEventListener("load", () => ScrollTrigger.refresh());
