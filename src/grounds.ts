/*
 * The grounds behind the story: one continuous journey.
 *
 *   Limpar    water seen at eye level; it rises as the hero leaves
 *   Tratar    a drop falls into it and opens a deep green bench
 *   Hidratar  cream advances over the bench
 *   Proteger  sunlight sweeps in; the tube throws its shadow on the wall
 *   Marca     dusk rises: the symbol on its own
 *   Rotina    day rises onto the surface the four share
 *
 * Textures are drawn once, small, from SVG lighting filters (no image files,
 * nothing per frame). Each ground grows over the last through a moving clip
 * shape, and everything is a pure function of the scroll position.
 */
import { measureStage } from "./storyStage";
import { passage, smooth, travel } from "./storyTimeline";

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
    <rect width="100%" height="100%" fill="#b9cfb4" filter="url(#f)"/>`,
  ),
  // Cream: a soft, folded relief lit from the upper left.
  cream: svg(
    900,
    900,
    `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.0042 0.0065" numOctaves="3" seed="11" result="n"/>
      <feDisplacementMap in="n" in2="n" scale="120" xChannelSelector="R" yChannelSelector="G" result="w"/>
      <feGaussianBlur in="w" stdDeviation="1.4" result="b"/>
      <feDiffuseLighting in="b" surfaceScale="16" diffuseConstant="1.12" lighting-color="#ffffff" result="d"><feDistantLight azimuth="225" elevation="48"/></feDiffuseLighting>
      <feComposite in="d" in2="SourceGraphic" operator="arithmetic" k1="0.74" k2="0" k3="0.3" k4="0"/>
    </filter>
    <rect width="100%" height="100%" fill="#ecebdd" filter="url(#f)"/>`,
  ),
  // A fine paper grain laid over every ground, so none of them is flat.
  grain: svg(
    280,
    280,
    `<filter id="f" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 0.24  0 0 0 0 0.18  0 0 0 0 0.13  0 0 0 0.14 0"/>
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

export function createGrounds(stage: HTMLElement) {
  const root = stage.querySelector<HTMLElement>("[data-grounds]")!;
  const grounds = Array.from(root.querySelectorAll<HTMLElement>("[data-ground]")).map((el) => ({
    el,
    inner: el.firstElementChild as HTMLElement,
  }));
  const pick = <T extends Element = HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const water = pick("water");
  const ripples = pick<SVGSVGElement>("ripples");
  const rings = Array.from(ripples.querySelectorAll<SVGCircleElement>("circle"));
  const drop = pick("drop");
  const beam = pick("beam");
  const cream = pick("cream");
  const sunlight = pick("sunlight");
  const fps = pick("fps");
  const halo = pick("halo");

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
  let impact = { x: 0, y: 0 };

  const measure = () => {
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    const boxes = measureStage();
    if (!boxes || boxes.slots.length < 4 || boxes.lineup.length < 4) return;
    const [bottle, serum] = boxes.slots;
    // The water line meets the foot of the bottle.
    horizon = bottle.y + bottle.h * 0.97;
    root.style.setProperty("--horizon", horizon.toFixed(1) + "px");
    ripples.style.left = bottle.x + bottle.w / 2 - bottle.h * 0.42 + "px";
    ripples.style.top = horizon - bottle.h * 0.07 + "px";
    ripples.style.width = bottle.h * 0.84 + "px";
    ripples.style.height = bottle.h * 0.14 + "px";
    // The serum stands on the bench's polished top.
    pick("bench").style.top = serum.y + serum.h - serum.h * 0.04 + "px";
    // The drop lands in the water, below where the serum will stand.
    impact = { x: serum.x + serum.w / 2, y: Math.min(horizon + height * 0.06, height * 0.95) };
    drop.style.left = impact.x + "px";
    // The surface of the close runs behind the four, under the front ones.
    const feet = boxes.lineup.map((b) => b.y + b.h);
    root.style.setProperty("--floor", Math.min(...feet) - boxes.lineup[0].h * 0.16 + "px");
  };

  /** The shape through which ground i grows over the one before it. */
  const reveal = (i: number, u: number): string => {
    const reach = Math.hypot(width, height);
    switch (i) {
      case 1: {
        // the ripple of the drop: flat on the water at first, then all round
        const r = u * reach * 1.1;
        return `ellipse(${r.toFixed(1)}px ${(r * (0.16 + 0.84 * u)).toFixed(1)}px at ${impact.x.toFixed(1)}px ${impact.y.toFixed(1)}px)`;
      }
      case 2: // cream advancing, a rounded front
        return `ellipse(${(90 + u * 80).toFixed(1)}% ${(u * 165).toFixed(1)}% at 38% 104%)`;
      case 3: {
        // sunlight sweeping in along a slant
        const x = 122 - u * 124;
        return `polygon(${x.toFixed(1)}% 0, 101% 0, 101% 101%, ${(x - 20).toFixed(1)}% 101%)`;
      }
      default: // dusk, then day, rising like a horizon with the camera's pan
        return `ellipse(${(110 + u * 60).toFixed(1)}% ${(u * 135).toFixed(1)}% at 50% 108%)`;
    }
  };

  const paint = (h: number, p: number) => {
    const shown = smooth(0.1, 0.6, h);
    root.style.opacity = shown.toFixed(3);
    if (shown <= 0) return;

    // Water rises to its line as the story begins.
    water.style.transform = `translate3d(0,${((1 - smooth(0.1, 0.9, h)) * (height - horizon)).toFixed(1)}px,0)`;

    // The drop falls first; the bench grows from where it lands.
    const fall = smooth(0.02, 0.36, passage(0, p));
    drop.style.opacity = fall > 0 && fall < 1 ? "1" : "0";
    drop.style.transform = `translate3d(-50%,${(fall * fall * (impact.y + 60) - 60).toFixed(1)}px,0) scaleY(${(1 + fall * 0.5).toFixed(2)})`;

    const reached = grounds.map((_, i) => {
      if (i === 0) return 1;
      if (i === 1) return smooth(0.36, 0.9, passage(0, p));
      return travel(i - 1, p);
    });
    let top = 0;
    reached.forEach((u, i) => {
      if (u >= 1) top = i;
    });
    grounds.forEach(({ el, inner }, i) => {
      const u = reached[i];
      // Grounds fully covered, or not yet begun, are not drawn at all.
      el.style.visibility = i < top || u <= 0 ? "hidden" : "";
      el.style.clipPath = i === 0 || u >= 1 || u <= 0 ? "" : reveal(i, u);
      // Each scene settles as it arrives.
      inner.style.transform = REDUCED_MOTION || i === 0 ? "" : `scale(${(1 + (1 - u) * 0.12).toFixed(4)})`;
    });

    // Water: rings spread from the foot of the bottle while it holds.
    if (top === 0) {
      rings.forEach((ring, i) => {
        const wave = (p * 12 + i / rings.length) % 1;
        ring.style.transform = `scale(${(0.2 + wave * 0.8).toFixed(3)})`;
        ring.style.opacity = (Math.sin(wave * Math.PI) * 0.9).toFixed(3);
      });
    }

    // Slow movements inside each scene, so a hold is never a still frame.
    const span = (from: number, to: number) => (REDUCED_MOTION ? 0.5 : smooth(from, to, p));
    beam.style.transform = `translate3d(${(span(0.12, 0.39) * 16 - 8).toFixed(2)}vw,0,0) rotate(24deg)`;
    const turn = span(0.28, 0.57);
    cream.style.transform = `rotate(${(-8 + turn * 16).toFixed(2)}deg) scale(${(1.18 - turn * 0.1).toFixed(3)})`;
    const day = span(0.48, 0.74);
    sunlight.style.transform = `translate3d(${(day * 10 - 7).toFixed(2)}vw,0,0) skewX(${(-18 + day * 8).toFixed(2)}deg)`;
    fps.style.transform = `translate3d(0,${(6 - day * 12).toFixed(2)}vh,0)`;
    halo.style.transform = `translate3d(-50%,-50%,0) scale(${(0.8 + span(0.68, 0.86) * 0.35).toFixed(3)})`;
  };

  return { measure, paint };
}
