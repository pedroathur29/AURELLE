/*
 * The grounds behind the story: one continuous journey.
 *
 *   Hero      night over the water, the symbol its only light
 *   Limpar    morning on the water, first seen through the symbol
 *   Tratar    a deep green bench
 *   Hidratar  cream
 *   Proteger  sunlight; the tube throws its shadow on the wall
 *   Marca     dusk: the symbol on its own
 *   Rotina    day, for the close
 *
 * After Limpar each ground passes in from the right behind a soft edge, at the
 * pace of the packages, so the whole story reads as one move; the close alone
 * comes from below, pushing the dusk up as the page would. The first is cut to
 * the symbol's opening by orb/scene.ts. The textures (water, cream, paper
 * grain) were rendered once from SVG lighting filters and saved, so no visit
 * pays to compute them again. Everything here is a pure function of the scroll
 * position.
 */
import waterUrl from "./assets/textures/water.webp?url";
import creamUrl from "./assets/textures/cream.webp?url";
import grainUrl from "./assets/textures/grain.webp?url";
import { whenNeeded } from "./idle";
import { heroFrame, measureStage } from "./storyStage";
import { passage, smooth, travel } from "./storyTimeline";

const TEXTURES = { water: waterUrl, cream: creamUrl, grain: grainUrl };
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createGrounds(stage: HTMLElement) {
  const root = stage.querySelector<HTMLElement>("[data-grounds]")!;
  const grounds = Array.from(root.querySelectorAll<HTMLElement>("[data-ground]")).map((el) => ({
    el,
    inner: el.firstElementChild as HTMLElement,
  }));
  const pick = <T extends Element = HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const ripples = pick<SVGSVGElement>("ripples");
  const rings = Array.from(ripples.querySelectorAll<SVGCircleElement>("circle"));
  const beam = pick("beam");
  const cream = pick("cream");
  const sunlight = pick("sunlight");
  const fps = pick("fps");
  const halo = pick("halo");
  const night = pick("night");
  const monument = pick("monument");
  const monumentWord = pick("monument-word");
  const echo = pick("echo");
  const orbit = pick<SVGSVGElement>("orbit");
  let monumentSize = 0;
  const mirror = pick("mirror");
  const veil = pick("veil");
  const glint = pick("glint");
  const rays = pick("rays");
  const shield = pick("shield");
  const fpsValue = pick("fps-value");
  let shownFactor = -1;

  // Only the story shows them, so the first screen does not wait for them.
  whenNeeded(() => {
    for (const [name, url] of Object.entries(TEXTURES)) root.style.setProperty(`--tx-${name}`, `url("${url}")`);
  });

  let width = 1;
  let height = 1;
  let horizon = 0;
  let hero = heroFrame(1, 1);
  let tube = { x: 0, y: 0, r: 1 };

  const measure = () => {
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    hero = heroFrame(width, height);
    root.style.setProperty("--hx", (hero.cx * 100).toFixed(2) + "%");
    root.style.setProperty("--hy", (hero.cy * 100).toFixed(2) + "%");
    root.style.setProperty("--hz", Math.min(hero.horizon, height).toFixed(1) + "px");
    // The symbol's light, mirrored under its foot on the still water.
    const reach = hero.r * 1.25;
    mirror.style.left = hero.cx * width - reach / 2 + "px";
    mirror.style.width = reach + "px";
    mirror.style.height = Math.max(0, Math.min(hero.r * 0.9, height - hero.horizon)) + "px";
    mirror.style.display = hero.upright ? "none" : "";
    // The name at monument scale fills the width of the screen.
    monument.style.display = echo.style.display = hero.upright ? "none" : "";
    if (!hero.upright) {
      const now = parseFloat(getComputedStyle(monumentWord).fontSize) || 1;
      // The whole word, never wider than the screen allows and never taller
      // than a quarter of it, so it always fits above the water line.
      monumentSize = Math.min((now * width * 0.86) / Math.max(1, monumentWord.offsetWidth), height * 0.35);
      root.style.setProperty("--mono-size", monumentSize.toFixed(1) + "px");
    }
    const ringR = hero.r * 1.02;
    orbit.style.left = hero.cx * width - ringR + "px";
    orbit.style.top = hero.cy * height - ringR + "px";
    orbit.style.width = orbit.style.height = ringR * 2 + "px";
    const boxes = measureStage();
    if (!boxes || boxes.slots.length < 4) return;
    const [bottle, serum, , tubeBox] = boxes.slots;
    tube = { x: tubeBox.x + tubeBox.w / 2, y: tubeBox.y + tubeBox.h / 2, r: Math.hypot(width, height) };
    shield.style.left = tube.x + "px";
    shield.style.top = tube.y + "px";
    // The water line meets the foot of the bottle.
    horizon = bottle.y + bottle.h * 0.97;
    root.style.setProperty("--horizon", horizon.toFixed(1) + "px");
    ripples.style.left = bottle.x + bottle.w / 2 - bottle.h * 0.42 + "px";
    ripples.style.top = horizon - bottle.h * 0.07 + "px";
    ripples.style.width = bottle.h * 0.84 + "px";
    ripples.style.height = bottle.h * 0.14 + "px";
    // The serum stands on the bench's polished top.
    pick("bench").style.top = serum.y + serum.h - serum.h * 0.04 + "px";
  };

  /** How far across the screen the edge of a passing ground is feathered. */
  const FEATHER = 16;

  const paint = (h: number, p: number) => {
    root.style.opacity = "1";
    root.style.setProperty("--lift", smooth(0.4, 0.9, h).toFixed(3));
    // The opening, as the camera sets off: the name sinks below the water line,
    // its reflection goes first, and the ring of measure opens past the symbol.
    if (h < 1) {
      night.style.transform = REDUCED_MOTION ? "" : `scale(${(1 + smooth(0, 1, h) * 0.24).toFixed(4)})`;
      if (!hero.upright) {
        const sink = smooth(0.06, 0.7, h) * monumentSize * 0.9;
        monumentWord.style.transform = `translate3d(-50%,calc(-0.915em + ${sink.toFixed(1)}px),0)`;
        monument.style.clipPath = `inset(0 0 ${Math.max(0, height - hero.horizon - monumentSize * 0.03).toFixed(1)}px 0)`;
        echo.style.opacity = (0.24 * (1 - smooth(0, 0.3, h))).toFixed(3);
      }
      monument.style.opacity = (1 - smooth(0.22, 0.52, h)).toFixed(3);
      orbit.style.opacity = (1 - smooth(0, 0.3, h)).toFixed(3);
      orbit.style.transform = `rotate(${(h * 50).toFixed(2)}deg) scale(${(1 + smooth(0, 0.5, h) * 1.4).toFixed(3)})`;
      mirror.style.opacity = (0.7 * (1 - smooth(0, 0.45, h))).toFixed(3);
    }
    ripples.style.opacity = smooth(0.84, 1, h).toFixed(3);

    // Limpar: a light mist lies on the water as the camera arrives, and the
    // gesture wipes it clear from left to right as its word comes, a glint
    // riding on the front of the wipe. It is done by the time the scene rests.
    const clean = REDUCED_MOTION ? 1 : smooth(0.82, 1, h) * 0.85 + smooth(0, 0.035, p) * 0.15;
    veil.style.opacity = REDUCED_MOTION ? "0" : (smooth(0.6, 0.82, h) * 0.6).toFixed(3);
    veil.style.setProperty("--clean", clean.toFixed(4));
    glint.style.transform = `translate3d(${((clean * 1.3 - 0.2) * width).toFixed(1)}px,0,0)`;
    glint.style.opacity = h > 0.8 ? (Math.sin(Math.min(1, clean) * Math.PI) * 0.95).toFixed(3) : "0";

    const reached = grounds.map((_, i) => (i === 0 ? 1 : travel(i - 1, p)));
    let top = 0;
    reached.forEach((u, i) => {
      if (u >= 1) top = i;
    });
    grounds.forEach(({ el, inner }, i) => {
      const u = reached[i];
      // Grounds fully covered, or not yet begun, are not drawn at all.
      el.style.visibility = i < top || u <= 0 ? "hidden" : "";
      if (i === 0) return;
      // The last passage is vertical: two screens, one under the other.
      const last = grounds.length - 1;
      if (i >= last - 1) {
        const y = i === last ? 1 - u : -reached[last];
        el.style.transform = REDUCED_MOTION || y === 0 ? "" : `translate3d(0,${(y * 100).toFixed(3)}%,0)`;
      }
      if (i === last) {
        el.style.maskImage = inner.style.transform = "";
        return;
      }
      const edge = 100 + FEATHER - u * (100 + 2 * FEATHER);
      el.style.maskImage =
        u <= 0 || u >= 1
          ? ""
          : `linear-gradient(100deg, transparent ${(edge - FEATHER).toFixed(2)}%, #000 ${(edge + FEATHER).toFixed(2)}%)`;
      // It comes in with the camera's move and settles as it arrives.
      inner.style.transform = REDUCED_MOTION ? "" : `translate3d(${((1 - u) * 4).toFixed(2)}%,0,0) scale(${(1 + (1 - u) * 0.09).toFixed(4)})`;
    });

    // Water: faint rings spread from the foot of the bottle while it holds.
    if (top === 0) {
      rings.forEach((ring, i) => {
        const wave = (p * 12 + i / rings.length) % 1;
        ring.style.transform = `scale(${(0.2 + wave * 0.8).toFixed(3)})`;
        ring.style.opacity = (Math.sin(wave * Math.PI) * 0.28).toFixed(3);
      });
    }

    // Slow movements inside each scene, so a hold is never a still frame.
    const span = (from: number, to: number) => (REDUCED_MOTION ? 0.5 : smooth(from, to, p));
    // Tratar: the shaft of light crosses the bench and gathers on the serum.
    beam.style.transform = `translate3d(${(span(0.12, 0.39) * 16 - 8).toFixed(2)}vw,0,0) rotate(24deg)`;
    beam.style.opacity = (0.45 + span(0.16, 0.3) * 0.55).toFixed(3);
    // Hidratar: the cream is worked, turning and settling under the jar.
    const turn = span(0.28, 0.57);
    cream.style.transform = `rotate(${(-14 + turn * 26).toFixed(2)}deg) scale(${(1.28 - turn * 0.2).toFixed(3)})`;
    const day = span(0.48, 0.74);
    sunlight.style.transform = `translate3d(${(day * 10 - 7).toFixed(2)}vw,0,0) skewX(${(-18 + day * 8).toFixed(2)}deg)`;
    fps.style.transform = `translate3d(0,${(6 - day * 12).toFixed(2)}vh,0)`;
    // The number leaves with the words, before the tube passes in front of it.
    fps.style.opacity = (1 - smooth(0, 0.3, passage(3, p))).toFixed(3);
    // Proteger: hard rays cross the sunlit wall; a shade opens from the tube
    // and softens every ray it reaches, and the factor counts up with it.
    const sun = smooth(0.46, 0.56, p) * (1 - smooth(0.66, 0.72, p));
    rays.style.opacity = sun.toFixed(3);
    // The factor reaches 50 before the scene rests, never on a late frame.
    const cover = REDUCED_MOTION ? (sun > 0 ? 1 : 0) : smooth(0.53, 0.592, p);
    const radius = cover * Math.max(width, height) * 0.62;
    rays.style.setProperty("--sx", (tube.x).toFixed(1) + "px");
    rays.style.setProperty("--sy", (tube.y).toFixed(1) + "px");
    rays.style.setProperty("--sr", radius.toFixed(1) + "px");
    shield.style.transform = `translate(-50%,-50%) scale(${(cover * 1.24).toFixed(4)})`;
    shield.style.opacity = (cover > 0 ? 1 - smooth(0.85, 1, cover) * 0.35 : 0).toFixed(3);
    const factor = Math.round(cover * 50);
    if (factor !== shownFactor) {
      shownFactor = factor;
      fpsValue.textContent = String(factor);
    }

    halo.style.transform = `translate3d(-50%,-50%,0) scale(${(0.8 + span(0.68, 0.86) * 0.35).toFixed(3)})`;
  };

  return { measure, paint };
}
