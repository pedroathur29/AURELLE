/*
 * The material behind the story: a single shape that changes state as the
 * scroll goes on, from a pool of water to a drop, a round of cream, a low
 * sun and the arch the four packages stand in. Because it is one continuous
 * form, each act flows into the next instead of replacing it.
 *
 * Sizes are worked out from the slots when the screen changes; per frame only
 * transform, opacity, corner radii and fills are written.
 */
import { measureStage, type Box, type StageBoxes } from "./storyStage";
import { passage, smooth, travel } from "./storyTimeline";

/** The base element's side, in CSS (style.css .matter__shape). */
const BASE = 600;

interface Form {
  /** Centre and size in pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
  /** Corner radii in %: top-left, top-right, bottom-right, bottom-left (x, then y). */
  radii: number[];
  fill: number[];
  /** The page's own ground behind the form. */
  wash: number[];
}

const round = [50, 50, 50, 50, 50, 50, 50, 50];

function forms({ slots, lineup, mark }: StageBoxes): Form[] {
  const [water, drop, cream, sun] = slots;

  // A wide, flat pool under the first package.
  const pool: Form = {
    x: water.x + water.w / 2,
    y: water.y + water.h * 0.93,
    w: water.w * 1.5,
    h: water.h * 0.2,
    turn: 0,
    radii: round,
    fill: [222, 212, 198],
    wash: [243, 239, 233],
  };
  // A drop: a circle with one corner left sharp, turned to point upwards.
  // A little off centre, so its point shows beside the leaning neck.
  const side = Math.min(drop.w * 1.18, drop.h * 0.82);
  const teardrop: Form = {
    x: drop.x + drop.w / 2 + side * 0.06,
    y: drop.y + drop.h - side * 0.52,
    w: side,
    h: side,
    turn: 45,
    radii: [4, 50, 50, 50, 4, 50, 50, 50],
    fill: [233, 210, 181],
    wash: [244, 237, 227],
  };
  // A soft, slightly uneven round of cream.
  const dab = Math.min(cream.h * 1.08, cream.w * 1.12);
  const whip: Form = {
    x: cream.x + cream.w / 2,
    y: cream.y + cream.h / 2,
    w: dab * 1.04,
    h: dab * 0.96,
    turn: 0,
    radii: [44, 56, 52, 48, 54, 46, 50, 50],
    fill: [233, 212, 210],
    wash: [246, 238, 236],
  };
  // A low sun, up and to the side of the last package.
  const disc = Math.min(sun.h * 0.78, sun.w * 0.86);
  const light: Form = {
    x: sun.x + sun.w - disc * 0.46,
    y: sun.y + disc * 0.56,
    w: disc,
    h: disc,
    turn: 0,
    radii: round,
    fill: [236, 195, 153],
    wash: [247, 234, 222],
  };
  // The arch of the collection's cards, around the whole shelf.
  const left = Math.min(...lineup.map((b) => b.x));
  const right = Math.max(...lineup.map((b) => b.x + b.w));
  const top = Math.min(...lineup.map((b) => b.y));
  const foot = Math.max(...lineup.map((b) => b.y + b.h));
  // On narrow screens the arch must start below the title and symbol.
  const crown = Math.max(top - (foot - top) * 0.12, mark.y + mark.h);
  const arch: Form = {
    x: (left + right) / 2,
    y: (crown + foot) / 2,
    w: (right - left) * 1.06,
    h: foot - crown,
    turn: 0,
    radii: [50, 50, 0, 0, 58, 58, 0, 0],
    fill: [232, 219, 205],
    wash: [245, 240, 232],
  };
  return [pool, teardrop, whip, light, arch];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAll = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t));
const rgb = (c: number[]) => `rgb(${c.map(Math.round).join(",")})`;

export function createMatter(stage: HTMLElement) {
  const find = <T extends Element>(name: string) => stage.querySelector(`[data-${name}]`) as unknown as T;
  const wash = find<HTMLElement>("wash");
  const shape = find<HTMLElement>("shape");
  const ripples = find<SVGSVGElement>("ripples");
  const rings = Array.from(ripples.querySelectorAll<SVGCircleElement>("circle"));
  const swirl = find<SVGSVGElement>("swirl");
  const stroke = swirl.querySelector("path")!;
  const rays = find<SVGSVGElement>("rays");
  const ledge = find<HTMLElement>("ledge");

  // The swirl of cream: a spiral opening outwards.
  const points = Array.from({ length: 90 }, (_, i) => {
    const a = i * 0.14;
    const r = 46 + i * 0.6;
    return `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r * 0.9).toFixed(1)}`;
  });
  stroke.setAttribute("d", "M" + points.join("L"));

  let states: Form[] = [];
  let slots: Box[] = [];

  /** Sizes and places a decoration once per layout. */
  const place = (el: Element, x: number, y: number, w: number, h: number) => {
    const style = (el as HTMLElement).style;
    style.width = w + "px";
    style.height = h + "px";
    style.left = x - w / 2 + "px";
    style.top = y - h / 2 + "px";
  };

  const measure = () => {
    const boxes = measureStage();
    if (!boxes || boxes.slots.length < 4 || boxes.lineup.length < 4) return;
    slots = boxes.slots;
    states = forms(boxes);
    const [pool, , whip, light, arch] = states;
    place(ripples, pool.x, pool.y, pool.w * 1.15, pool.h * 1.5);
    const coil = Math.min(whip.w * 1.2, document.documentElement.clientWidth * 0.94);
    place(swirl, whip.x, whip.y, coil, coil);
    const reach = Math.min(light.w * 1.55, slots[3].w * 1.5);
    place(rays, light.x, light.y, reach, reach);
    place(ledge, arch.x, arch.y + arch.h / 2, arch.w * 1.12, 1);
  };

  const paint = (h: number, p: number) => {
    if (!states.length) return;
    const t = [travel(0, p), travel(1, p), travel(2, p), travel(3, p)];
    // The state in play: passages never overlap, so at most one is mid-way.
    let form = states[0];
    t.forEach((u, i) => {
      if (u <= 0) return;
      const next = states[i + 1];
      form = {
        x: mix(form.x, next.x, u),
        y: mix(form.y, next.y, u),
        w: mix(form.w, next.w, u),
        h: mix(form.h, next.h, u),
        turn: mix(form.turn, next.turn, u),
        radii: mixAll(form.radii, next.radii, u),
        fill: mixAll(form.fill, next.fill, u),
        wash: mixAll(form.wash, next.wash, u),
      };
    });

    const shown = smooth(0.55, 1, h);
    const r = form.radii.map((v) => v.toFixed(1) + "%");
    shape.style.opacity = shown.toFixed(3);
    shape.style.borderRadius = `${r.slice(0, 4).join(" ")} / ${r.slice(4).join(" ")}`;
    shape.style.background = rgb(form.fill);
    shape.style.transform =
      `translate3d(${(form.x - BASE / 2).toFixed(1)}px,${(form.y - BASE / 2).toFixed(1)}px,0) ` +
      `rotate(${form.turn.toFixed(2)}deg) scale(${(form.w / BASE).toFixed(4)},${(form.h / BASE).toFixed(4)})`;
    wash.style.opacity = shown.toFixed(3);
    wash.style.background = rgb(form.wash);

    // Water: rings spreading from the foot of the bottle as the reader moves.
    const water = shown * (1 - t[0]);
    ripples.style.opacity = water.toFixed(3);
    if (water > 0.01) {
      rings.forEach((ring, i) => {
        const wave = (p * 9 + i / rings.length) % 1;
        ring.style.transform = `scale(${(0.25 + wave * 0.75).toFixed(3)})`;
        ring.style.opacity = (Math.sin(wave * Math.PI) * 0.9).toFixed(3);
      });
    }

    // Cream: the swirl is drawn while the jar holds, turning as it goes.
    const whipped = t[1] * (1 - t[2]);
    swirl.style.opacity = whipped.toFixed(3);
    if (whipped > 0.01) {
      const drawn = smooth(0.5, 1, passage(1, p)) * 0.45 + smooth(0.45, 0.58, p) * 0.55;
      stroke.style.strokeDashoffset = (1 - drawn).toFixed(3);
      swirl.style.transform = `rotate(${((p - 0.45) * 260).toFixed(1)}deg)`;
    }

    // Sunlight: rays open and wheel slowly round the disc.
    const sunlit = t[2] * (1 - smooth(0, 0.5, t[3]));
    rays.style.opacity = sunlit.toFixed(3);
    if (sunlit > 0.01) {
      rays.style.transform = `rotate(${((p - 0.56) * 220).toFixed(1)}deg) scale(${(0.7 + 0.3 * t[2]).toFixed(3)})`;
    }

    // The ledge draws itself under the line-up.
    const set = smooth(0.4, 1, t[3]);
    ledge.style.opacity = set.toFixed(3);
    ledge.style.transform = `scaleX(${set.toFixed(3)})`;
  };

  return { measure, paint };
}
