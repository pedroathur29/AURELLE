import * as THREE from "three";
import { buildSymbolGeometry, SYMBOL_RADIUS } from "./symbolGeometry";
import { createPearlGlass } from "./pearlGlass";
import { studioEnvironment } from "./studio";
import { createProducts, type ProductModel } from "./products";
import { holdAt, smooth, travel } from "../storyTimeline";
import { measureStage, type Box, type StageBoxes } from "../storyStage";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * Each act poses its package differently: leaning, seen from above, laid
 * across like a ray of light; and turns it over its own span of angles,
 * keeping the label towards the reader.
 */
const POSES = [
  { lean: 0, nod: 0, from: -0.55, to: 0.2 }, // upright, rising from water
  { lean: 0.19, nod: 0, from: -0.35, to: 0.3 }, // tipped, as if about to pour
  { lean: 0, nod: 0.3, from: -0.5, to: 0.15 }, // seen from above, lid first
  { lean: -0.34, nod: 0, from: -0.3, to: 0.3 }, // a diagonal
];
/** Turns of the four on the closing shelf, each facing in a little. */
const SHELF_TURNS = [0.18, 0.08, -0.04, -0.16];

/*
 * Each act has its own light, as a photographer would set it: clear and
 * frontal over the water, a low raking light that draws the serum's glass,
 * soft from straight above for the open jar, and a warm sun from the side the
 * disc sits on. The close returns to the studio light of the photographs.
 */
interface Lighting {
  key: [number, number, number];
  colour: number;
  strength: number;
  rim: number;
}
const LIGHTS: Lighting[] = [
  { key: [-1.5, 5, 7], colour: 0xf6f7f6, strength: 1.1, rim: 0.9 },
  { key: [-7, 1.5, 3.5], colour: 0xfff1e4, strength: 1.4, rim: 1.25 },
  { key: [0.5, 8, 2.5], colour: 0xfff6f2, strength: 1.05, rim: 0.8 },
  { key: [6.5, 4.5, 4], colour: 0xffe4c6, strength: 1.45, rim: 0.85 },
  { key: [-4, 5, 5], colour: 0xfff6ee, strength: 1.15, rim: 1.0 },
];

/*
 * The part of each package a callout points at, in the package's own frame:
 * across and up from its centre, as shares of its height. The pump valve,
 * the dropper's collar, the edge of the jar's lid, the tube's cap.
 */
const PARTS: [number, number][] = [
  [0.02, 0.34],
  [0.0, 0.3],
  [0.5, 0.2],
  [0.0, -0.43],
];

/** The window inside the ring, as a share of the symbol's outer radius. */
const LENS_OPENING = 0.7;
/** The lens element's side in CSS pixels (style.css .lens). */
const LENS_BASE = 240;

export interface OrbScene {
  /** hero: 0 at the top, 1 when the story starts. story: 0..1 through it. */
  setTimeline(hero: number, story: number): void;
  destroy(): void;
}

/**
 * One shot of the sequence. cx/cy place the symbol on screen (viewport
 * fractions), r is its radius in pixels; the camera distance follows from r
 * and fov. az/el orbit the camera, rx/ry/rz turn the symbol itself.
 */
interface Shot {
  cx: number;
  cy: number;
  r: number;
  fov: number;
  az: number;
  el: number;
  rx: number;
  ry: number;
  rz: number;
  light: number;
  shadow: number;
}

function createShadow() {
  const size = 128;
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const ctx = surface.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(150,116,90,0.5)");
  gradient.addColorStop(0.45, "rgba(150,116,90,0.2)");
  gradient.addColorStop(1, "rgba(150,116,90,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(surface),
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(5.2, 0.62, 1);
  return { sprite, material };
}

/** Throws when WebGL is unavailable; the caller shows the photo instead. */
export function createOrbScene(canvas: HTMLCanvasElement): OrbScene {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const lowPower = cores <= 4 || memory <= 4;
  // Phones: dense screens hide aliasing, and every pixel costs battery.
  const handheld = window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
  const light = lowPower || handheld;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !handheld,
    alpha: true,
    powerPreference: lowPower ? "default" : "high-performance",
  });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : handheld ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  // Two passes: the symbol, then the products in front of it.
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  const geometry = buildSymbolGeometry(light ? 150 : 240, light ? 10 : 18);
  const glass = createPearlGlass(geometry);
  scene.add(glass.group);

  const shadow = createShadow();
  scene.add(shadow.sprite);

  // The packages have their own scene, lens and studio light, so the pearl
  // symbol's shading stays exactly as it was.
  const productScene = new THREE.Scene();
  const environment = studioEnvironment(renderer);
  productScene.environment = environment;
  productScene.environmentIntensity = 0.85;
  // Key from the upper left as in the photographs, a cool-neutral rim behind.
  const key = new THREE.DirectionalLight(0xfff6ee, 1.15);
  key.position.set(-4, 5, 5);
  // A firmer rim draws the outline that separates pale glass from the page.
  const rim = new THREE.DirectionalLight(0xfffaf4, 1.0);
  rim.position.set(5, 3, -4);
  productScene.add(key, rim);
  const productCamera = new THREE.PerspectiveCamera(20, 1, 1, 100);
  // At z = 0 the visible height is VIEW units: screen fractions map to units.
  const VIEW = 10;
  const lens = VIEW / 2 / Math.tan(THREE.MathUtils.degToRad(10));
  productCamera.position.set(0, lens * Math.sin(0.09), lens * Math.cos(0.09));
  productCamera.lookAt(0, 0, 0);
  // If the models cannot load, the page falls back to the still story.
  const products = createProducts(
    () => canvas.dispatchEvent(new Event("productsfailed")),
    renderer.capabilities.getMaxAnisotropy(),
  );
  products.ready.then(() => products.models.forEach((m) => productScene.add(m.pivot)));
  let boxes: StageBoxes | null = null;

  const target = { hero: 0, story: 0 };
  const current = { hero: 0, story: 0 };
  let started = false;
  let width = 1;
  let height = 1;
  let visible = true;
  let rafId = 0;
  let elapsed = 0;
  let slowFrames = 0;
  let last = 0;
  let shots: { hero: Shot; lenses: Shot[]; crown: Shot };
  const lightParts = LIGHTS.map((l) => ({ ...l, tint: new THREE.Color(l.colour) }));
  const tint = new THREE.Color();

  // The lens: a window centred in the ring, holding one close-up per act.
  const loupe = document.querySelector<HTMLElement>("[data-lens]");
  const lensWindow = loupe?.querySelector<HTMLElement>("[data-lens-window]");
  const details = lensWindow ? Array.from(lensWindow.querySelectorAll<HTMLElement>("img")) : [];

  function compose() {
    const wide = width / height >= 1;
    boxes = measureStage();
    // The hero keeps the 3/4 view of the reference photograph.
    const base = { fov: 30, az: 0, el: 0.1, rx: 0.06, ry: -0.62, rz: 0.05, light: 0, shadow: 1 };
    const side = width > 900;
    // Phone held sideways: smaller symbol, clear of the header and the text.
    const short = wide && height <= 500;
    const hero: Shot = short
      ? { ...base, cx: 0.74, cy: 0.55, r: Math.min(0.3 * height, 0.18 * width) }
      : wide
        ? { ...base, cx: side ? 0.72 : 0.7, cy: 0.5, r: Math.min(0.43 * height, 0.27 * width) }
        : // Upright: the symbol owns the top of the screen, the text the rest.
          { ...base, cx: 0.5, cy: 0.29, r: Math.min(0.3 * width, 0.15 * height) };
    // While the products lead, the symbol stops being the subject and becomes
    // an instrument: a small lens beside each package, seen face on, that
    // shows its material up close. It closes the story as the seal over the
    // four.
    const away: Shot = { ...base, cx: wide ? 0.82 : 0.6, cy: -0.28, r: 0.06 * height, light: 0.2, shadow: 0 };
    const at = (box: Box | undefined, turn: number): Shot =>
      box && box.h > 0
        ? { ...base, cx: (box.x + box.w / 2) / width, cy: (box.y + box.h / 2) / height, r: box.h / 2, rx: 0.04, ry: turn, rz: 0.02, light: 0.25, shadow: 0 }
        : away;
    const lenses = [0, 1, 2, 3].map((i) => at(boxes?.lenses[i], i % 2 ? 0.16 : -0.16));
    const mark = boxes?.mark;
    const crown: Shot = mark && mark.h > 0 ? { ...at(mark, -0.58), light: 0.2 } : away;
    shots = { hero, lenses, crown };
  }

  const ease = (from: number, to: number, v: number) => THREE.MathUtils.smoothstep(v, from, to);
  const mix = (a: Shot, b: Shot, t: number): Shot => {
    const out = {} as Shot;
    for (const key of Object.keys(a) as (keyof Shot)[]) out[key] = THREE.MathUtils.lerp(a[key], b[key], t);
    return out;
  };

  function render() {
    const h = current.hero;
    const p = current.story;
    const toLens = ease(0.1, 0.95, h);
    let shot = mix(shots.hero, shots.lenses[0], toLens);
    for (let i = 0; i < 3; i++) shot = mix(shot, shots.lenses[i + 1], travel(i, p));
    shot = mix(shot, shots.crown, travel(3, p));

    camera.fov = shot.fov;
    // Shift the window rather than the object, so the orbit stays centred.
    camera.setViewOffset(width, height, (0.5 - shot.cx) * width, (0.5 - shot.cy) * height, width, height);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
    const distance = (SYMBOL_RADIUS * (height / 2)) / (shot.r * tanHalf);
    camera.position.set(
      distance * Math.sin(shot.az) * Math.cos(shot.el),
      distance * Math.sin(shot.el),
      distance * Math.cos(shot.az) * Math.cos(shot.el),
    );
    camera.lookAt(0, 0, 0);

    // As a lens it holds still, so the close-up stays centred in it.
    const float = REDUCED_MOTION ? 0 : 1 - toLens;
    glass.group.position.y = float * Math.sin(elapsed * 0.7) * 0.09;
    glass.group.rotation.set(
      shot.rx + float * Math.sin(elapsed * 0.31) * 0.06,
      shot.ry + float * Math.sin(elapsed * 0.23) * 0.16,
      shot.rz + float * Math.sin(elapsed * 0.19) * 0.04,
    );
    glass.uniforms.uLight.value = shot.light;

    // The contact shadow tightens as the symbol drifts down towards it.
    shadow.sprite.position.set(0.55, -SYMBOL_RADIUS - 0.12, 0);
    shadow.material.opacity = shot.shadow * (1 - float * Math.sin(elapsed * 0.7) * 0.15);

    paintLens(shot, h, p);
    setLight(p);

    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    placeProducts(h, p);
    // Products only: a filmic curve keeps the highlights on glass, metal and
    // white plastic from clipping; the symbol keeps its own tuned shading.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.render(productScene, productCamera);
    renderer.toneMapping = THREE.NoToneMapping;
  }

  /*
   * The close-up follows the ring exactly (same damped values). Between acts
   * the lens closes like an iris and opens on the next package; while an act
   * holds, the detail drifts slowly across the window.
   */
  function paintLens(shot: Shot, h: number, p: number) {
    if (!loupe || !lensWindow || details.length < 4) return;
    const t = [travel(0, p), travel(1, p), travel(2, p)];
    const open = ease(0.78, 1, h) * (1 - ease(0, 0.35, travel(3, p)));
    loupe.style.opacity = open > 0.01 ? "1" : "0";
    if (open <= 0.01) return;
    let showing = 0;
    let iris = 1;
    t.forEach((u, i) => {
      if (u <= 0) return;
      iris *= 1 - ease(0.05, 0.45, u) * (1 - ease(0.55, 0.95, u));
      if (u >= 0.5) showing = i + 1;
    });
    const side = 2 * shot.r * LENS_OPENING;
    loupe.style.transform =
      `translate3d(${(shot.cx * width - side / 2).toFixed(1)}px,${(shot.cy * height - side / 2).toFixed(1)}px,0) ` +
      `scale(${(side / LENS_BASE).toFixed(4)})`;
    lensWindow.style.transform = `scale(${(open * iris).toFixed(3)})`;
    const drift = REDUCED_MOTION ? 0 : holdAt(showing, p).t - 0.5;
    details.forEach((img, i) => {
      img.style.opacity = i === showing ? "1" : "0";
      if (i === showing) img.style.transform = `translate3d(0,${(-drift * 14).toFixed(2)}%,0)`;
    });
  }

  /** The key light moves with the story: each passage carries one setup into the next. */
  function setLight(p: number) {
    let from = lightParts[0];
    let k = [...from.key];
    let strength = from.strength;
    let rimStrength = from.rim;
    tint.copy(from.tint);
    for (let i = 0; i < 4; i++) {
      const u = travel(i, p);
      if (u <= 0) break;
      const to = lightParts[i + 1];
      k = k.map((v, n) => THREE.MathUtils.lerp(v, to.key[n], u));
      strength = THREE.MathUtils.lerp(strength, to.strength, u);
      rimStrength = THREE.MathUtils.lerp(rimStrength, to.rim, u);
      tint.lerp(to.tint, u);
      from = to;
    }
    key.position.set(k[0], k[1], k[2]);
    key.color.copy(tint);
    key.intensity = strength;
    rim.intensity = rimStrength;
  }

  interface Pose {
    /** Centre and height, in pixels of the stage. */
    x: number;
    y: number;
    size: number;
    lean: number;
    nod: number;
    turn: number;
  }

  /** The package fitted into a box, standing near its foot. */
  function fit(model: ProductModel, box: Box, lean: number, nod: number) {
    const c = Math.cos(lean);
    const s = Math.abs(Math.sin(lean));
    const across = model.aspect * c + s;
    const up = (c + model.aspect * s) * Math.cos(nod) + model.aspect * Math.sin(nod);
    // 1.1: room for the lifted pipette or lid.
    const size = Math.min(box.w / across, box.h / (up * 1.1));
    return { x: box.x + box.w / 2, y: box.y + box.h - (size * up) / 2 - size * 0.02, size };
  }

  /*
   * The shortest trip that takes one package fully off an edge and brings the
   * next fully in from the opposite one: the further they went, the longer
   * the stage would stand empty. Both travel it together, so they stay apart.
   */
  function trip(i: number, axis: "x" | "y") {
    const [leaving, coming] = [i, i + 1].map((n) => {
      const model = products.models[n];
      const look = POSES[n];
      const pose = fit(model, boxes!.slots[n], look.lean, look.nod);
      const c = Math.cos(look.lean);
      const s = Math.abs(Math.sin(look.lean));
      const half = (pose.size * (axis === "x" ? model.aspect * c + s : c + model.aspect * s)) / 2;
      return { at: pose[axis], half: half * 1.15 };
    });
    const span = axis === "x" ? width : height;
    return Math.max(leaving.at + leaving.half, span - coming.at + coming.half);
  }

  const lerp = THREE.MathUtils.lerp;
  const blend = (a: Pose, b: Pose, t: number): Pose => ({
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    size: lerp(a.size, b.size, t),
    lean: lerp(a.lean, b.lean, t),
    nod: lerp(a.nod, b.nod, t),
    turn: lerp(a.turn, b.turn, t),
  });

  /*
   * The packages travel as solid objects, never fading through one another.
   * Each passage moves in its own way: the water carries the first off
   * sideways, the drop lifts away as the jar surfaces from below, the jar
   * slides off as the tube swings down from the corner, and at the close the
   * tube glides to its place while the other three join it on the shelf.
   */
  function placeProducts(h: number, p: number) {
    // Nothing to place until the models have arrived.
    if (products.models.length < 4 || !boxes || boxes.slots.length < 4 || boxes.lineup.length < 4) return;
    const upright = width < height;
    const float = REDUCED_MOTION ? 0 : 1;
    const t = [travel(0, p), travel(1, p), travel(2, p), travel(3, p)];
    const trips = [trip(0, "x"), trip(1, "y"), trip(2, "x")];
    // One scale for the whole shelf, so the four keep their true proportions.
    const unit = Math.min(
      ...products.models.map((m, i) => {
        const box = boxes!.lineup[i];
        return Math.min(box.w / (m.aspect * m.height), box.h / (m.height * 1.04));
      }),
    );

    products.models.forEach((model, i) => {
      const look = POSES[i];
      const hold = holdAt(i, p);
      const box = boxes!.slots[i];
      const turned = lerp(look.from, look.to, smooth(0, 1, hold.t));
      let pose: Pose = { ...fit(model, box, look.lean, look.nod), lean: look.lean, nod: look.nod, turn: turned };
      pose.size *= 0.96 + 0.04 * smooth(0, 1, hold.t);

      const shelfBox = boxes!.lineup[i];
      const size = unit * model.height;
      const shelf: Pose = {
        x: shelfBox.x + shelfBox.w / 2,
        y: shelfBox.y + shelfBox.h - size / 2,
        size,
        lean: 0,
        nod: model.height < 0.7 ? 0.1 : 0,
        turn: SHELF_TURNS[i],
      };

      const into = i === 0 ? 1 : t[i - 1];
      const out = i < 3 ? t[i] : 0;
      const gathered = t[3];
      let opacity = 1;

      // Arrivals.
      if (i === 0) {
        // Rises as the hero lifts; upright it stays put, clear of the words.
        const arrive = ease(upright ? 0.6 : 0.2, 1, h);
        pose.y += (1 - arrive) * height * (upright ? 0.03 : 0.6);
        pose.turn -= (1 - arrive) * 0.8;
        opacity = ease(upright ? 0.55 : 0.2, upright ? 0.9 : 0.5, h);
      } else if (i === 1) {
        pose.x += (1 - into) * trips[0];
        pose.lean += (1 - into) * 0.55;
        pose.turn += (1 - into) * 1.2;
      } else if (i === 2) {
        pose.y += (1 - into) * trips[1];
        pose.turn -= (1 - into) * 1.6;
      } else {
        pose.x += (1 - into) * trips[2];
        pose.y -= (1 - into) * height * 0.28;
        pose.lean -= (1 - into) * 0.8;
        pose.turn += (1 - into) * 1.4;
      }

      // Departures.
      if (i === 0) {
        pose.x -= out * trips[0];
        pose.lean += out * 0.45;
        pose.turn -= out * 1.2;
      } else if (i === 1) {
        pose.y -= out * trips[1];
        pose.turn += out * 1.6;
      } else if (i === 2) {
        pose.x -= out * trips[2];
        pose.size *= 1 - out * 0.3;
        pose.turn -= out * 1.4;
      }

      let shown = (i === 0 || into > 0) && out < 1;
      if (i === 3) {
        pose = blend(pose, shelf, gathered);
      } else if (gathered > 0 && out >= 1) {
        // The first three return together from the left, keeping their order.
        pose = { ...shelf, x: shelf.x - (1 - gathered) * width * 1.1, turn: shelf.turn - (1 - gathered) * 1.2 };
        shown = true;
      }

      model.setOpacity(shown ? opacity : 0);
      if (!shown || opacity <= 0.01) return;
      const bob = float * Math.sin(elapsed * 0.8 + i * 1.7) * 0.004 * (1 - gathered);
      model.pivot.position.set(
        (pose.x / width - 0.5) * (width / height) * VIEW,
        (0.5 - pose.y / height - bob) * VIEW,
        0,
      );
      model.pivot.scale.setScalar((pose.size / height) * VIEW);
      model.pivot.rotation.set(pose.nod, pose.turn, pose.lean);
      // Settled on the shelf, the four answer one after another: the pump
      // presses, the pipette lifts, the lid rises, then rest.
      const call = smooth(0, 1, (p - 0.91 - i * 0.017) / 0.035);
      model.setGesture(hold.gesture * (1 - gathered) + (REDUCED_MOTION ? 0 : Math.sin(call * Math.PI) * 0.8));
    });
  }

  /*
   * Measuring marks drawn to the packages as they hold: the serum's focus
   * brackets, and each callout's line from its label to the part it names.
   * Worked out once per layout, from the same fit the packages stand in.
   */
  function annotate() {
    if (products.models.length < 4 || !boxes || boxes.slots.length < 4) return;
    const panel = document.querySelector<HTMLElement>(".story__sticky");
    if (!panel) return;
    const origin = panel.getBoundingClientRect();
    const acts = panel.querySelectorAll<HTMLElement>("[data-act]");
    products.models.forEach((model, i) => {
      const look = POSES[i];
      const pose = fit(model, boxes!.slots[i], look.lean, look.nod);
      const c = Math.cos(look.lean);
      const s = Math.sin(look.lean);
      if (i === 1) {
        const focus = document.querySelector<HTMLElement>("[data-focus]");
        const w = pose.size * (model.aspect * c + Math.abs(s)) * 1.08;
        const h = pose.size * (c + model.aspect * Math.abs(s)) * 1.06;
        if (focus) {
          focus.style.left = pose.x - w / 2 + "px";
          focus.style.top = pose.y - h / 2 + "px";
          focus.style.width = w + "px";
          focus.style.height = h + "px";
        }
      }
      const act = acts[i];
      const note = act?.querySelector<HTMLElement>("[data-note]");
      const line = act?.querySelector<SVGLineElement>("[data-leader] line");
      const dot = act?.querySelector<SVGCircleElement>("[data-leader] circle");
      if (!note || !line || !dot || note.offsetParent === null) return;
      const [across, up] = PARTS[i];
      const ax = pose.x + (across * c - up * s) * pose.size;
      const ay = pose.y - (across * s + up * c) * Math.cos(look.nod) * pose.size;
      const label = note.getBoundingClientRect();
      const lx = label.left - origin.left;
      const right = ax > lx + label.width / 2;
      const sx = right ? lx + label.width + 10 : lx - 10;
      const sy = label.top - origin.top + label.height / 2;
      line.setAttribute("x1", sx.toFixed(1));
      line.setAttribute("y1", sy.toFixed(1));
      line.setAttribute("x2", ax.toFixed(1));
      line.setAttribute("y2", ay.toFixed(1));
      dot.setAttribute("cx", ax.toFixed(1));
      dot.setAttribute("cy", ay.toFixed(1));
    });
  }

  function resize() {
    const stage = canvas.parentElement;
    // Fonts can settle after the fallback has removed the canvas.
    if (!stage) return;
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    productCamera.aspect = width / height;
    productCamera.updateProjectionMatrix();
    compose();
    annotate();
    render();
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    const raw = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(raw, 0.05);
    elapsed += dt;

    // Light damping hides wheel steps without detaching from the scroll.
    const k = started ? 1 - Math.exp(-dt * 9) : 1;
    started = true;
    current.hero += (target.hero - current.hero) * k;
    current.story += (target.story - current.story) * k;
    render();

    // Sustained slow frames: trade resolution for smoothness, once.
    slowFrames = raw > 0.034 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 30 && pixelRatio > 1) {
      slowFrames = 0;
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
    }
  }

  function start() {
    // Reduced motion draws a single still frame (see resize), never a loop.
    if (!rafId && !REDUCED_MOTION) {
      last = 0;
      rafId = requestAnimationFrame(frame);
    }
  }
  function stop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.parentElement!);
  // The slots move with the panel and with late fonts.
  const panel = document.querySelector(".story__sticky");
  if (panel) resizeObserver.observe(panel);
  document.fonts?.ready.then(() => resize());
  // Models can arrive after the only frame of a still page.
  products.ready.then(() => {
    annotate();
    render();
  });
  resize();

  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) start();
    else stop();
  });
  io.observe(canvas.parentElement!);
  start();

  function onVisibilityChange() {
    if (document.hidden) stop();
    else if (visible) start();
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  return {
    setTimeline(hero: number, story: number) {
      target.hero = THREE.MathUtils.clamp(hero, 0, 1);
      target.story = THREE.MathUtils.clamp(story, 0, 1);
    },
    destroy() {
      stop();
      resizeObserver.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      geometry.dispose();
      glass.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      products.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
