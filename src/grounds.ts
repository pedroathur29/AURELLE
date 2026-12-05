/*
 * The grounds behind the story: one scene per gesture.
 *
 *   Limpar    water seen at eye level, a surface you could touch
 *   Tratar    a dark bench under a raking light, the serum in focus marks
 *   Hidratar  a field of cream seen from above
 *   Proteger  hard sunlight cutting the frame in two
 *   the close the plinths the four stand on
 *
 * Textures are drawn once, small, from SVG lighting filters (no image files,
 * nothing per frame). Between gestures the next ground wipes over the last
 * from the side the packages travel: the ground and its contents counter-move,
 * so only transforms change while scrolling.
 */
import { measureStage, type Box } from "./storyStage";
import { smooth, travel } from "./storyTimeline";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const svg = (w: number, h: number, body: string) =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);

const TEXTURES = {
  // Glossy liquid: long, low ripples catching a light from the side.
  water: svg(
    960,
    480,
    `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.028" numOctaves="3" seed="7" result="n"/>
      <feSpecularLighting in="n" surfaceScale="5" specularConstant="1.15" specularExponent="22" lighting-color="#ffffff" result="s"><feDistantLight azimuth="265" elevation="32"/></feSpecularLighting>
      <feComposite in="s" in2="SourceGraphic" operator="arithmetic" k1="0" k2="0.75" k3="1" k4="0"/>
    </filter>
    <rect width="100%" height="100%" fill="#c3d5bf" filter="url(#f)"/>`,
  ),
  // Matte cream: a soft, folded relief lit from the upper left.
  cream: svg(
    900,
    900,
    `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.007" numOctaves="4" seed="11" result="n"/>
      <feDisplacementMap in="n" in2="n" scale="90" xChannelSelector="R" yChannelSelector="G" result="w"/>
      <feDiffuseLighting in="w" surfaceScale="9" diffuseConstant="1.08" lighting-color="#ffffff" result="d"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>
      <feComposite in="d" in2="SourceGraphic" operator="arithmetic" k1="0.82" k2="0" k3="0.2" k4="0"/>
    </filter>
    <rect width="100%" height="100%" fill="#e2e4d3" filter="url(#f)"/>`,
  ),
  // A fine paper grain laid over every ground, so none of them is flat.
  grain: svg(
    280,
    280,
    `<filter id="f" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 0.24  0 0 0 0 0.18  0 0 0 0 0.13  0 0 0 0.16 0"/>
    </filter>
    <rect width="100%" height="100%" filter="url(#f)"/>`,
  ),
};

/** Draws an SVG texture once into a bitmap, so the browser never re-runs its filter. */
async function bake(url: string, w: number, h: number): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  try {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.92));
    return blob ? URL.createObjectURL(blob) : url;
  } catch {
    return url;
  }
}

/** Which way each ground arrives from: [x, y] as a share of the screen. */
const ARRIVALS: [number, number][] = [
  [0, 0],
  [1, 0], // the serum comes in from the right
  [0, 1], // the jar surfaces from below
  [0, -1], // the light falls from above
  [-1, 0], // the first three return from the left
];

export function createGrounds(stage: HTMLElement) {
  const root = stage.querySelector<HTMLElement>("[data-grounds]")!;
  const grounds = Array.from(root.querySelectorAll<HTMLElement>("[data-ground]")).map((el) => ({
    el,
    inner: el.firstElementChild as HTMLElement,
  }));
  const water = root.querySelector<HTMLElement>("[data-water]")!;
  const ripples = root.querySelector<SVGSVGElement>("[data-ripples]")!;
  const rings = Array.from(ripples.querySelectorAll<SVGCircleElement>("circle"));
  const sunlight = root.querySelector<HTMLElement>("[data-sunlight]")!;

  Promise.all([bake(TEXTURES.water, 960, 480), bake(TEXTURES.cream, 900, 900), bake(TEXTURES.grain, 280, 280)])
    .then(([w, c, g]) => {
      root.style.setProperty("--tx-water", `url("${w}")`);
      root.style.setProperty("--tx-cream", `url("${c}")`);
      root.style.setProperty("--tx-grain", `url("${g}")`);
    })
    .catch(() => {});

  let width = 1;
  let height = 1;
  let horizon = 0;

  const measure = () => {
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    const boxes = measureStage();
    if (!boxes || boxes.slots.length < 4) return;
    const [bottle, , , tube] = boxes.slots;
    // The water line meets the foot of the bottle.
    horizon = bottle.y + bottle.h * 0.97;
    root.style.setProperty("--horizon", horizon.toFixed(1) + "px");
    const place = (el: HTMLElement | SVGSVGElement, b: Box) => {
      el.style.left = b.x + "px";
      el.style.top = b.y + "px";
      el.style.width = b.w + "px";
      el.style.height = b.h + "px";
    };
    place(ripples, { x: bottle.x - bottle.w * 0.45, y: horizon - bottle.w * 0.16, w: bottle.w * 1.9, h: bottle.w * 0.32 });
    // The edge of the light runs past the tube.
    root.style.setProperty("--sun-x", (tube.x + tube.w * 0.5).toFixed(1) + "px");
    root.style.setProperty("--sun-y", (tube.y + tube.h * 0.5).toFixed(1) + "px");
  };

  const paint = (h: number, p: number) => {
    const shown = smooth(0.55, 1, h);
    root.style.opacity = shown.toFixed(3);
    if (shown <= 0) return;

    // Water rises to its line as the story begins.
    const rise = 1 - smooth(0.45, 1, h);
    water.style.transform = `translate3d(0,${(rise * (height - horizon)).toFixed(1)}px,0)`;

    let top = 0;
    grounds.forEach(({ el, inner }, i) => {
      const u = i === 0 ? 1 : travel(i - 1, p);
      const [ax, ay] = ARRIVALS[i];
      const dx = (1 - u) * ax * width;
      const dy = (1 - u) * ay * height;
      el.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;
      inner.style.transform = `translate3d(${(-dx).toFixed(1)}px,${(-dy).toFixed(1)}px,0)`;
      if (u >= 1) top = i;
    });
    // Grounds fully covered by a later one are not drawn at all.
    grounds.forEach(({ el }, i) => (el.style.visibility = i < top ? "hidden" : ""));

    // Water: rings spread from the foot of the bottle while it holds.
    if (top === 0) {
      rings.forEach((ring, i) => {
        const wave = (p * 9 + i / rings.length) % 1;
        ring.style.transform = `scale(${(0.2 + wave * 0.8).toFixed(3)})`;
        ring.style.opacity = (Math.sin(wave * Math.PI) * 0.9).toFixed(3);
      });
    }

    // Sunlight: the edge of the light turns as the tube holds, like a
    // shadow moving across a wall.
    const day = REDUCED_MOTION ? 0.5 : smooth(0.6, 0.9, p);
    sunlight.style.transform = `rotate(${(-22 + 26 * day).toFixed(2)}deg)`;
  };

  return { measure, paint };
}
