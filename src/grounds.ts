/*
 * The grounds behind the story: one continuous journey.
 *
 *   Hero      night over the water, the symbol its only light
 *   Limpar    water seen at eye level; it rises as the hero leaves
 *   Tratar    a drop falls into it and opens a deep green bench
 *   Hidratar  cream advances over the bench
 *   Proteger  sunlight sweeps in; the tube throws its shadow on the wall
 *   Marca     dusk rises: the symbol on its own
 *   Rotina    day opens from the end of the tunnel, for the close
 *
 * The textures (water, cream, paper grain) were rendered once from SVG
 * lighting filters and saved, so no visit pays to compute them again. Each ground grows over the last through a moving clip
 * shape, and everything is a pure function of the scroll position.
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
  const water = pick("water");
  const ripples = pick<SVGSVGElement>("ripples");
  const rings = Array.from(ripples.querySelectorAll<SVGCircleElement>("circle"));
  const drop = pick("drop");
  const beam = pick("beam");
  const cream = pick("cream");
  const sunlight = pick("sunlight");
  const fps = pick("fps");
  const halo = pick("halo");
  const glow = pick("glow");
  const shade = pick("shade");
  const monument = pick("monument");
  const monumentWord = pick("monument-word");
  const echo = pick("echo");
  const orbit = pick<SVGSVGElement>("orbit");
  let monumentSize = 0;
  const mirror = pick("mirror");
  const veil = pick("veil");
  const glint = pick("glint");
  const touch = pick<SVGSVGElement>("touch");
  const touchRings = Array.from(touch.querySelectorAll<SVGCircleElement>("circle"));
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
  let impact = { x: 0, y: 0 };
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
    touch.style.left = hero.cx * width - hero.r * 1.1 + "px";
    touch.style.top = hero.horizon - hero.r * 0.09 + "px";
    touch.style.width = hero.r * 2.2 + "px";
    touch.style.height = hero.r * 0.18 + "px";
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
    // The drop lands in the water, below where the serum will stand.
    impact = { x: serum.x + serum.w / 2, y: Math.min(horizon + height * 0.06, height * 0.95) };
    drop.style.left = impact.x + "px";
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
      default: // dusk rising like a horizon with the camera's pan
        return `ellipse(${(110 + u * 60).toFixed(1)}% ${(u * 135).toFixed(1)}% at 50% 108%)`;
    }
  };

  const paint = (h: number, p: number) => {
    // The opening already stands on this ground: a band of the water waits at
    // the foot of the screen under a night sky lit only by the symbol. As the
    // hero leaves, the water rises to its line and the night lifts.
    root.style.opacity = "1";
    const rise = (1 - smooth(0.1, 0.9, h)) * (hero.horizon - horizon);
    water.style.transform = `translate3d(0,${rise.toFixed(1)}px,0)`;
    // The name sinks below the water line as the hero leaves; its
    // reflection goes first, and the rings of measure fade with the night.
    if (!hero.upright) {
      const sink = smooth(0.02, 0.55, h) * monumentSize * 0.9;
      monumentWord.style.transform = `translate3d(-50%,calc(-0.915em + ${sink.toFixed(1)}px),0)`;
      monument.style.clipPath = `inset(0 0 ${Math.max(0, height - horizon - rise - monumentSize * 0.03).toFixed(1)}px 0)`;
      echo.style.opacity = (0.24 * (1 - smooth(0, 0.3, h))).toFixed(3);
    }
    orbit.style.opacity = (1 - smooth(0, 0.4, h)).toFixed(3);
    orbit.style.transform = `rotate(${(h * 50).toFixed(2)}deg) scale(${(1 + smooth(0, 0.4, h) * 0.18).toFixed(3)})`;
    const night = 1 - smooth(0.04, 0.62, h);
    shade.style.opacity = night.toFixed(3);
    glow.style.opacity = night.toFixed(3);
    ripples.style.opacity = smooth(0.6, 0.95, h).toFixed(3);
    mirror.style.opacity = (0.7 * (1 - smooth(0, 0.45, h))).toFixed(3);

    // As the symbol lifts off the water it leaves two rings behind it.
    const lift = smooth(0.02, 0.7, h);
    touch.style.opacity = lift > 0 && lift < 1 ? "1" : "0";
    touchRings.forEach((ring, i) => {
      const wave = Math.min(1, Math.max(0, lift * 1.4 - i * 0.4));
      ring.style.transform = `scale(${(0.15 + wave * 0.85).toFixed(3)})`;
      ring.style.opacity = (Math.sin(wave * Math.PI) * 0.85).toFixed(3);
    });

    // Limpar: the night lifts into a morning mist on the water, and the
    // gesture wipes it clear from left to right as its word arrives, a glint
    // riding on the front of the wipe. It is done by the time the scene rests.
    const clean = REDUCED_MOTION ? 1 : smooth(0.66, 1, h) * 0.85 + smooth(0, 0.035, p) * 0.15;
    veil.style.opacity = REDUCED_MOTION ? "0" : smooth(0.22, 0.58, h).toFixed(3);
    veil.style.setProperty("--clean", clean.toFixed(4));
    glint.style.transform = `translate3d(${((clean * 1.3 - 0.2) * width).toFixed(1)}px,0,0)`;
    glint.style.opacity = (Math.sin(Math.min(1, clean) * Math.PI) * 0.95).toFixed(3);

    // The drop falls first; the bench grows from where it lands.
    const fall = smooth(0.02, 0.36, passage(0, p));
    drop.style.opacity = fall > 0 && fall < 1 ? "1" : "0";
    drop.style.transform = `translate3d(-50%,${(fall * fall * (impact.y + 60) - 60).toFixed(1)}px,0) scaleY(${(1 + fall * 0.5).toFixed(2)})`;

    const reached = grounds.map((_, i) => {
      if (i === 0) return 1;
      if (i === 1) return smooth(0.36, 0.9, passage(0, p));
      if (i === 5) return smooth(0.58, 0.98, passage(4, p)) ** 1.6;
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
      // Day is the light at the end of the tunnel: a glow with no edge that
      // grows until it is everything.
      if (i === 5) {
        el.style.clipPath = "";
        const r = u * Math.hypot(width, height) * 0.9;
        el.style.maskImage =
          u <= 0 || u >= 1 ? "" : `radial-gradient(circle at 50% 50%, #000 ${(r * 0.25).toFixed(0)}px, transparent ${r.toFixed(0)}px)`;
      }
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
    // Tratar: the shaft of light crosses the bench and gathers on the serum.
    beam.style.transform = `translate3d(${(span(0.12, 0.39) * 16 - 8).toFixed(2)}vw,0,0) rotate(24deg)`;
    beam.style.opacity = (0.45 + span(0.16, 0.3) * 0.55).toFixed(3);
    // Hidratar: the cream is worked, turning and settling under the jar.
    const turn = span(0.28, 0.57);
    cream.style.transform = `rotate(${(-14 + turn * 26).toFixed(2)}deg) scale(${(1.28 - turn * 0.2).toFixed(3)})`;
    const day = span(0.48, 0.74);
    sunlight.style.transform = `translate3d(${(day * 10 - 7).toFixed(2)}vw,0,0) skewX(${(-18 + day * 8).toFixed(2)}deg)`;
    fps.style.transform = `translate3d(0,${(6 - day * 12).toFixed(2)}vh,0)`;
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
