import * as THREE from "three";
import { buildSymbolGeometry, SYMBOL_RADIUS } from "./symbolGeometry";
import { createPearlGlass } from "./pearlGlass";
import { studioEnvironment } from "./studio";
import { createProducts, prefetchProducts, type ProductModel } from "./products";
import { createDrop } from "./drop";
import { behind, radius } from "./glass";
import { createOpening } from "./opening";
import { breathe, onFirstMove, whenNeeded } from "../idle";
import { holdAt, pipetteOut, smooth, travel } from "../storyTimeline";
import { heroFrame, measureStage, type Box, type StageBoxes } from "../storyStage";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * Each act poses its package differently: standing in water, tipped on the
 * bench, seen from above, laid across the sunlight; and turns it over its own
 * span of angles, keeping the label towards the reader. `mirror` is how much
 * the surface under it reflects.
 */
const POSES = [
  { lean: 0, nod: 0.02, from: -0.28, to: 0.24, mirror: 0 },
  { lean: 0.16, nod: 0.04, from: -0.4, to: 0.34, mirror: 0.1 },
  { lean: 0, nod: 0.34, from: -0.5, to: 0.2, mirror: 0 },
  { lean: -0.3, nod: 0.02, from: -0.34, to: 0.34, mirror: 0 },
];
/*
 * The way through the symbol: the camera ends this far past its centre, on a
 * curve that grows the ring at a steady rate (see approach).
 */
const PAST = -1.4;
const CURVE = 2.4;
const NOWHERE = "polygon(0 0, 0 0, 0 0)";

/*
 * Each station has its own light, as a photographer would set it: clear over
 * the water, a low key and a hard green-white rim that draw the serum's glass
 * out of the dark, soft from above for the cream, a warm sun from the side,
 * and an even studio light for the close. (The last two have no package.)
 */
interface Lighting {
  key: [number, number, number];
  colour: number;
  strength: number;
  rim: number;
  rimColour: number;
  /** Studio reflections and exposure of the product pass. */
  env: number;
  exposure: number;
}
const STUDIO: Lighting = { key: [-4, 6, 5], colour: 0xfff6ee, strength: 1.35, rim: 1.3, rimColour: 0xfffaf4, env: 0.9, exposure: 1.02 };
export const LIGHTS: Lighting[] = [
  { key: [-3, 5, 6], colour: 0xf5faf2, strength: 1.2, rim: 1.2, rimColour: 0xe4f2e0, env: 0.92, exposure: 1.0 },
  { key: [-7, 2.5, 2.5], colour: 0xffeedb, strength: 1.9, rim: 3.2, rimColour: 0xd9f0d4, env: 0.62, exposure: 1.06 },
  { key: [-1.5, 8, 2.5], colour: 0xfff8ee, strength: 1.45, rim: 0.9, rimColour: 0xf0f6ea, env: 0.98, exposure: 0.98 },
  { key: [7, 4.5, 3.5], colour: 0xffdcb2, strength: 2.1, rim: 1.1, rimColour: 0xdfeedb, env: 0.72, exposure: 1.0 },
  STUDIO,
  STUDIO,
];

/** The soft shadow the tube throws on the sunlit wall (an element behind). */
const CAST_OFFSET: [number, number] = [-0.2, 0.05];

export interface OrbScene {
  /**
   * hero: 0 at the top, 1 when the story starts. story: 0..1 through it. Both
   * already eased by the page, which shares them with the words and grounds.
   */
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
export async function createOrbScene(canvas: HTMLCanvasElement): Promise<OrbScene> {
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const lowPower = cores <= 4 || memory <= 4;
  // Phones: dense screens hide aliasing, and every pixel costs battery.
  const handheld = window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
  const light = lowPower || handheld;

  // Opening the GL context is the single costliest step: it gets a turn of
  // its own, apart from setting the renderer up on it.
  const settings: WebGLContextAttributes = {
    alpha: true,
    antialias: !handheld,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: lowPower ? "default" : "high-performance",
  };
  await breathe();
  const context = canvas.getContext("webgl2", settings);
  if (!context) throw new Error("WebGL unavailable");
  await breathe();
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...settings });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : handheld ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  // Asking for compile logs stalls until each shader is done: dev only.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  await breathe();
  // Two passes: the symbol, then the products in front of it.
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  const segments = light ? 150 : 240;
  const geometry = buildSymbolGeometry(segments, light ? 10 : 18);
  const opening = createOpening(geometry, segments);
  const glass = createPearlGlass(geometry);
  scene.add(glass.group);
  await breathe();

  const shadow = createShadow();
  scene.add(shadow.sprite);

  // The packages have their own scene, lens and studio light, so the pearl
  // symbol's shading stays exactly as it was.
  const productScene = new THREE.Scene();
  let environment: THREE.Texture | null = null;
  productScene.environmentIntensity = 0.85;
  // Key from the upper left as in the photographs, a cool-neutral rim behind.
  const key = new THREE.DirectionalLight(0xfff6ee, 1.15);
  key.position.set(-4, 5, 5);
  // A firmer rim draws the outline that separates pale glass from the page.
  const rim = new THREE.DirectionalLight(0xfffaf4, 1.0);
  rim.position.set(5, 3, -4);
  productScene.add(key, rim);
  const drop = createDrop();
  productScene.add(drop.group);
  const productCamera = new THREE.PerspectiveCamera(20, 1, 1, 100);
  // At z = 0 the visible height is VIEW units: screen fractions map to units.
  const VIEW = 10;
  const lens = VIEW / 2 / Math.tan(THREE.MathUtils.degToRad(10));
  productCamera.position.set(0, lens * Math.sin(0.09), lens * Math.cos(0.09));
  productCamera.lookAt(0, 0, 0);
  let products: ReturnType<typeof createProducts> | null = null;
  let staged = false;
  let destroyed = false;

  /*
   * The packages are not in the first screen: their studio, files,
   * shaders and textures are prepared after it, one step at a time, so no single step
   * holds the page. Nothing is drawn until all of it is ready.
   */
  async function loadProducts() {
    if (destroyed) return;
    environment = await studioEnvironment(renderer);
    productScene.environment = environment;
    await breathe();
    if (destroyed) return;
    // If the models cannot load, the page falls back to the still story.
    products = createProducts(
      () => canvas.dispatchEvent(new Event("productsfailed")),
      renderer.capabilities.getMaxAnisotropy(),
    );
    await products.ready;
    for (const model of products.models) {
      for (const part of [model.pivot, model.reflection]) {
        await breathe();
        if (destroyed) return;
        part.traverse((o) => {
          const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
          if (map) renderer.initTexture(map);
        });
        // The tone curve is part of the shader that gets compiled.
        renderer.toneMapping = THREE.NeutralToneMapping;
        const compiled = renderer.compileAsync(part, productCamera, productScene);
        renderer.toneMapping = THREE.NoToneMapping;
        await compiled;
      }
    }
    if (destroyed) return;
    products.models.forEach((m) => productScene.add(m.pivot, m.reflection));
    staged = true;
    // Models can arrive after the only frame of a still page.
    render();
  }
  let boxes: StageBoxes | null = null;

  const current = { hero: 0, story: 0 };
  // What stands behind the symbol's openings, in the page behind the canvas.
  const night = document.querySelector<HTMLElement>("[data-night]");
  const firstScene = document.querySelector<HTMLElement>("[data-window-first]");
  const water = document.querySelector<HTMLElement>("[data-water]");
  const written = new Map<HTMLElement, Record<string, string>>();
  const lightParts = LIGHTS.map((l) => ({ ...l, tint: new THREE.Color(l.colour), rimTint: new THREE.Color(l.rimColour) }));
  /** Writes a style only when it changes: most frames change nothing. */
  const write = (el: HTMLElement | null, name: "clipPath" | "opacity" | "visibility" | "transform", value: string) => {
    if (!el) return;
    const known = written.get(el) ?? {};
    if (known[name] === value) return;
    known[name] = value;
    written.set(el, known);
    el.style[name] = value;
  };
  let width = 1;
  let height = 1;
  let visible = true;
  let rafId = 0;
  let elapsed = 0;
  // The opening answers the cursor a little (fine pointers only).
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (!REDUCED_MOTION && window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener(
      "pointermove",
      (e) => {
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      },
      { passive: true },
    );
  }
  let slowFrames = 0;
  let last = 0;
  // At rest only the slow drift and the drops move: they are drawn less often
  // than a 120 Hz screen refreshes. (4 ms of slack for the screen's own beat.)
  const restEvery = 1000 / (light ? 30 : 60) - 4;
  let drawnAt = 0;
  let drew = false;
  const drawn = { hero: -1, story: -1 };
  let shots: { hero: Shot; coming: Shot; alone: Shot };
  const cast = document.querySelector<HTMLElement>("[data-cast]");

  function compose() {
    boxes = measureStage();
    // The hero keeps the 3/4 view of the reference photograph.
    const base = { fov: 30, az: 0, el: 0.1, rx: 0.06, ry: -0.62, rz: 0.05, light: 0, shadow: 1 };
    // The opening stands on the water line (shared with the grounds); upright,
    // the symbol owns the top of the screen and the text the rest.
    const frame = heroFrame(width, height);
    // The reference's 3/4 view: the band leans and flows as a ribbon. Where
    // it floats over the name it casts no contact shadow across the letters.
    const hero: Shot = { ...base, cx: frame.cx, cy: frame.cy, r: frame.r, shadow: frame.upright ? 1 : 0 };
    // While the products lead the symbol is not on stage at all. It comes
    // back once, from further along the same way, alone in its own pause.
    const box = boxes?.symbol;
    const alone: Shot =
      box && box.h > 0
        ? { ...base, cx: (box.x + box.w / 2) / width, cy: (box.y + box.h / 2) / height, r: box.h / 2, ry: -0.5, light: 0.15, shadow: 0 }
        : { ...hero, cx: 0.5, cy: 0.42, shadow: 0 };
    // Wholly past the right edge, and a little further away.
    const coming: Shot = { ...alone, cx: 1 + (alone.r * 0.75) / width, r: alone.r * 0.6, ry: -1.15, rx: 0.2 };
    hero.light = 0.22;
    shots = { hero, coming, alone };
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
    const back = travel(3, p);
    const gone = travel(4, p);
    // 0..1 from the opening, through the symbol, into the first scene.
    const u = REDUCED_MOTION || back > 0 ? 0 : h;
    const shot = back > 0 ? mix(shots.coming, shots.alone, back) : { ...shots.hero };
    // After its pause it scrolls up with its screen, straight and without the
    // camera moving: it goes through the symbol only once, in the opening.
    if (gone > 0) shot.cy -= gone;
    glass.group.visible = (back > 0 && gone < 1) || h < 1;

    // The opening: the symbol turns into place once and follows the cursor,
    // then holds still while the camera comes to it.
    const calm = back > 0 ? 1 : 1 - smooth(0, 0.22, u);
    const answering = back > 0 ? 0 : calm;
    const intro = REDUCED_MOTION ? 1 : THREE.MathUtils.smoothstep(elapsed, 0.15, 2.6);
    shot.r *= 1 - (1 - intro) * 0.1 * answering;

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

    // A slow drift of its own, plus a turn tied to the scroll in its pause.
    const float = REDUCED_MOTION ? 0 : calm;
    const turning = back > 0 && !REDUCED_MOTION ? Math.max(0, p - 0.76) * 5 : 0;
    glass.group.position.y = float * Math.sin(elapsed * 0.7) * 0.09;
    glass.group.rotation.set(
      shot.rx + answering * pointer.sy * 0.09 + float * Math.sin(elapsed * 0.31) * 0.06,
      shot.ry + turning + answering * (pointer.sx * 0.15 - (1 - intro) * 1.05) + float * Math.sin(elapsed * 0.23) * 0.16,
      shot.rz + float * Math.sin(elapsed * 0.19) * 0.04,
    );
    glass.uniforms.uLight.value = shot.light;

    const hole = u > 0 ? approach(u, shot) : null;

    // The first scene stands behind the symbol, seen only through it until the
    // camera is through.
    const first = u > 0 && u < 1 ? opening.read(glass.group, camera, width, height) : null;
    const through = u >= 1 || back > 0 || REDUCED_MOTION || !!first?.covered;
    if (first?.covered) glass.group.visible = false;
    write(firstScene, "visibility", u > 0 || through ? "" : "hidden");
    write(firstScene, "clipPath", through ? "" : (first?.clip ?? NOWHERE));
    // The morning comes up inside the ring as the camera sets off.
    write(firstScene, "opacity", through ? "" : smooth(0, 0.12, u).toFixed(3));
    write(night, "visibility", through ? "hidden" : "");

    // The contact shadow tightens as the symbol drifts down towards it.
    shadow.sprite.position.set(0.55, -SYMBOL_RADIUS - 0.12, 0);
    shadow.material.opacity = shot.shadow * calm * (1 - float * Math.sin(elapsed * 0.7) * 0.15);
    shadow.sprite.visible = glass.group.visible && gone === 0;

    const exposure = setLight(p);
    placeProducts(h, p, hole);
    placeClose(p);
    renderer.getDrawingBufferSize(behind.uRes.value);
    behind.uWipe.value = travel(0, p);
    behind.uWipe2.value = travel(1, p);
    behind.uClose.value = gone > 0 ? 1 : 0;

    renderer.clear();
    if (first && !first.covered) {
      // Behind the ring: the sheet round the hole hides everything outside it,
      // and the ribbon is drawn over what is left.
      renderer.render(opening.mask, camera);
      drawProducts(exposure);
      renderer.clearDepth();
      renderer.render(scene, camera);
    } else {
      renderer.render(scene, camera);
      renderer.clearDepth();
      drawProducts(exposure);
    }
  }

  function drawProducts(exposure: number) {
    // Nothing of theirs on screen (the opening, the symbol's pause): no pass.
    if (!staged || !products?.models.some((m) => m.pivot.visible)) return;
    // Products only: a filmic curve keeps the highlights on glass, metal and
    // white plastic from clipping; the symbol keeps its own tuned shading.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = exposure;
    renderer.render(productScene, productCamera);
    renderer.toneMapping = THREE.NoToneMapping;
  }

  /*
   * The camera sets off towards the opening and goes through it. The symbol
   * does not move: the lens widens a little and the distance closes so that
   * the ring grows at a steady rate. Returns where the hole is on screen.
   */
  function approach(u: number, shot: Shot) {
    const eased = lerp(u, smooth(0, 1, u), 0.5);
    const goal = boxes?.slots[0];
    // The way in bends towards where the first package will stand.
    const gx = goal ? lerp(0.5, (goal.x + goal.w / 2) / width, 0.5) : 0.5;
    const aim = smooth(0, 0.7, u);
    const cx = lerp(shot.cx, gx, aim);
    const cy = lerp(shot.cy, 0.5, aim);
    const fov = shot.fov + 14 * smooth(0.1, 0.9, u);
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const from = (SYMBOL_RADIUS * (height / 2)) / (shot.r * half);
    const d = (from + CURVE) * Math.pow((PAST + CURVE) / (from + CURVE), eased) - CURVE;
    const turn = smooth(0, 0.3, u);
    camera.fov = fov;
    camera.setViewOffset(width, height, (0.5 - cx) * width, (0.5 - cy) * height, width, height);
    camera.position.set(0, d * Math.sin(shot.el) * (1 - turn), d * Math.cos(shot.el));
    camera.lookAt(0, 0, lerp(0, camera.position.z - 10, turn));
    return { x: cx * width, y: cy * height };
  }

  /*
   * The four packages rise from below with the close, as part of that screen,
   * and stand there: in a row, or two by two upright.
   */
  function placeClose(p: number) {
    if (!staged || !products || products.models.length < 4) return;
    const into = travel(4, p);
    if (into <= 0) return;
    const upright = width / height < 1;
    const float = REDUCED_MOTION ? 0 : 1;
    const below = (1 - into) * height;
    products.models.forEach((model, i) => {
      const base = upright ? Math.min(height * 0.23, width * 0.5) : Math.min(height * 0.43, width * 0.27);
      const standX = upright ? width * (0.29 + (i % 2) * 0.42) : width * (0.5 + (i - 1.5) * 0.19);
      const foot = upright ? height * (i < 2 ? 0.52 : 0.78) : height * 0.775;
      const full = base * model.height;
      const size = full * (0.84 + 0.16 * into);
      const bob = float * Math.sin(elapsed * 0.8 + i * 1.7) * 0.004;
      const unitsX = (standX / width - 0.5) * (width / height) * VIEW;
      const unitsY = (0.5 - (foot + below - size / 2) / height - bob) * VIEW;
      const scale = (size / height) * VIEW;
      model.setOpacity(1);
      model.pivot.position.set(unitsX, unitsY, 0);
      model.pivot.scale.setScalar(scale);
      model.pivot.rotation.set(0.03, (1 - into) * 0.9 - (i - 1.5) * 0.12, 0);
      model.setReflection(0.1 * into, unitsY - scale / 2);
      if (i === 0) radius.gel.value = (size * 0.156) / width;
      if (i === 1) radius.serum.value = (size * 0.161) / width;
      model.setGesture(0);
      model.setAside(0);
      model.press(0, 0);
    });
  }

  /** The lights move with the story: each passage carries one setup into the next. */
  function setLight(p: number) {
    let from = lightParts[0];
    const k = [...from.key];
    let { strength, rim: rimStrength, env, exposure } = from;
    key.color.copy(from.tint);
    rim.color.copy(from.rimTint);
    for (let i = 0; i < lightParts.length - 1; i++) {
      const u = travel(i, p);
      if (u <= 0) break;
      const to = lightParts[i + 1];
      to.key.forEach((v, n) => (k[n] = THREE.MathUtils.lerp(k[n], v, u)));
      strength = THREE.MathUtils.lerp(strength, to.strength, u);
      rimStrength = THREE.MathUtils.lerp(rimStrength, to.rim, u);
      env = THREE.MathUtils.lerp(env, to.env, u);
      exposure = THREE.MathUtils.lerp(exposure, to.exposure, u);
      key.color.lerp(to.tint, u);
      rim.color.lerp(to.rimTint, u);
      from = to;
    }
    key.position.set(k[0], k[1], k[2]);
    key.intensity = strength;
    rim.intensity = rimStrength;
    productScene.environmentIntensity = env;
    return exposure;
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
   * The shortest trip that takes one package fully off the left edge and brings
   * the next fully in from the right: the further they went, the longer the
   * stage would stand empty. Both travel it together, so they stay apart.
   */
  function trip(i: number) {
    const [leaving, coming] = [i, i + 1].map((n) => {
      const model = products!.models[Math.min(n, 3)];
      const look = POSES[Math.min(n, 3)];
      const pose = fit(model, boxes!.slots[Math.min(n, 3)], look.lean, look.nod);
      const half = (pose.size * (model.aspect * Math.cos(look.lean) + Math.abs(Math.sin(look.lean)))) / 2;
      return { at: pose.x, half: half * 1.15 };
    });
    // The last one leaves by itself: the symbol follows it in.
    if (i === 3) return leaving.at + leaving.half;
    return Math.max(leaving.at + leaving.half, width - coming.at + coming.half);
  }

  const lerp = THREE.MathUtils.lerp;
  const dropFrom = new THREE.Vector3();
  const dropTo = new THREE.Vector3();
  // When the current run of drops began, on the scene's clock; -1 when none.
  let dripping = -1;

  /*
   * The packages travel as solid objects, never fading through one another,
   * and always the same way, as if the camera moved on along one counter: the
   * one in front falls behind to the left, turning, while the next comes
   * forward from the right. Between passages they keep drifting that way, and
   * the camera's height changes gradually from one scene's view to the next.
   * The first one is seen through the symbol before it is reached.
   */
  function placeProducts(h: number, p: number, hole: { x: number; y: number } | null) {
    // Nothing to place until the models have arrived.
    if (!staged || !products || products.models.length < 4 || !boxes || boxes.slots.length < 4) return;
    const float = REDUCED_MOTION ? 0 : 1;
    const t = [travel(0, p), travel(1, p), travel(2, p), travel(3, p)];
    const trips = [trip(0), trip(1), trip(2), trip(3)];
    let showCast = false;
    let waterline = 0;

    products.models.forEach((model, i) => {
      const look = POSES[i];
      const hold = holdAt(i, p);
      const box = boxes!.slots[i];
      const into = i === 0 ? 1 : t[i - 1];
      const out = t[i];
      const turned = lerp(look.from, look.to, smooth(0, 1, hold.t));
      const nod = out > 0 ? lerp(look.nod, POSES[Math.min(i + 1, 3)].nod, out) : lerp(POSES[Math.max(i - 1, 0)].nod, look.nod, into);
      const pose: Pose = { ...fit(model, box, look.lean, look.nod), lean: look.lean, nod, turn: turned };
      // It keeps coming slightly closer for as long as it is on stage, and
      // sits further back while it is on its way in or out.
      pose.size *= (0.94 + 0.06 * hold.t) * (1 - 0.16 * (1 - into + out));
      pose.x += float * (0.5 - hold.t) * width * 0.016;
      pose.x += (1 - into) * (i ? trips[i - 1] : 0) - out * trips[i];
      pose.lean *= 0.4 + 0.6 * into;
      pose.turn += (1 - into) * 0.9 - out * 0.9;

      let shown = i === 0 ? out < 1 : into > 0 && out < 1;
      let mirror = look.mirror;
      if (i === 0 && !REDUCED_MOTION) {
        const foot = pose.y + pose.size / 2;
        if (h < 1 && boxes) {
          // Far behind the ring at first, in the middle of its opening; it
          // comes to its place as the camera arrives.
          const settle = smooth(0.35, 0.95, h);
          const from = hole ?? { x: shots.hero.cx * width, y: shots.hero.cy * height };
          pose.size = lerp(shots.hero.r * 0.62, pose.size, Math.pow(smooth(0, 0.92, h), 1.3)) * smooth(0.02, 0.16, h);
          pose.x = lerp(from.x, pose.x, settle);
          pose.y = lerp(from.y, pose.y, settle);
          pose.turn -= (1 - settle) * 0.5;
          // The water it stands on comes with it.
          waterline = (pose.y + pose.size / 2 - foot) * (1 - smooth(0.86, 1, h));
        }
        mirror *= ease(0.55, 0.95, h);
        shown &&= h > 0.02;
      }
      if (i === 3) showCast = shown;

      model.setOpacity(shown ? 1 : 0);
      if (!shown) {
        if (i === 1) {
          drop.hide();
          dripping = -1;
          model.press(0, 0);
        }
        model.setReflection(0, 0);
        return;
      }
      // As the pipette is drawn out the bottle stands up and steps back, so the
      // two together keep the same place on the stage.
      const aside = i === 1 && !REDUCED_MOTION ? pipetteOut(p) : 0;
      pose.size *= 1 - aside * 0.28;
      pose.lean *= 1 - aside * 0.8;
      pose.y += aside * pose.size * model.lift * 0.5;
      const bob = float * Math.sin(elapsed * 0.8 + i * 1.7) * 0.003;
      const unitsX = (pose.x / width - 0.5) * (width / height) * VIEW;
      const unitsY = (0.5 - pose.y / height - bob) * VIEW;
      const scale = (pose.size / height) * VIEW;
      model.pivot.position.set(unitsX, unitsY, 0);
      model.pivot.scale.setScalar(scale);
      if (i === 0) radius.gel.value = (pose.size * 0.156) / width;
      if (i === 1) radius.serum.value = (pose.size * 0.161) / width;
      model.pivot.rotation.set(pose.nod, pose.turn, pose.lean);
      // The surface meets the lowest point of the (possibly tipped) package.
      const low = (Math.cos(pose.lean) + model.aspect * Math.abs(Math.sin(pose.lean))) / 2;
      model.setReflection(mirror, unitsY - low * scale);
      model.setGesture(hold.gesture);
      if (i === 1) {
        model.setAside(aside);
        // The drops start once the pipette has all but arrived, and stop as it
        // heads back.
        if (aside < 0.8) dripping = -1;
        else if (aside > 0.9 && dripping < 0) dripping = elapsed;
        if (dripping >= 0) {
          const answer = drop.update(model.tip(dropFrom), model.mouth(dropTo), scale, elapsed - dripping);
          model.press(answer.press, answer.glow);
        } else {
          drop.hide();
          model.press(0, 0);
        }
      }

      if (i === 3 && cast && showCast) {
        // The photograph's own proportions: no layout read per frame.
        const img = cast as HTMLImageElement;
        const w = pose.size * (img.naturalWidth / (img.naturalHeight || 1) || 0.41);
        const sun = 0.7 + 0.6 * hold.t;
        cast.style.height = pose.size.toFixed(1) + "px";
        cast.style.transform =
          `translate3d(${(pose.x - w / 2 + CAST_OFFSET[0] * pose.size * sun).toFixed(1)}px,` +
          `${(pose.y - pose.size / 2 + CAST_OFFSET[1] * pose.size).toFixed(1)}px,0) rotate(${(-pose.lean).toFixed(3)}rad)`;
      }
    });
    write(water, "transform", `translate3d(0,${waterline.toFixed(1)}px,0)`);
    // The water line the glass sees behind it (see grounds.ts).
    behind.uHorizon.value = (boxes.slots[0].y + boxes.slots[0].h * 0.97 + waterline) / height;
    if (cast) cast.style.visibility = showCast ? "visible" : "hidden";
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
    render();
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    const raw = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(raw, 0.05);
    elapsed += dt;
    const follow = 1 - Math.exp(-dt * 3);
    pointer.sx += (pointer.x - pointer.sx) * follow;
    pointer.sy += (pointer.y - pointer.sy) * follow;

    // Scrolling, the opening and the cursor get every frame the screen has.
    const moving =
      current.hero !== drawn.hero ||
      current.story !== drawn.story ||
      elapsed < 2.8 ||
      Math.abs(pointer.x - pointer.sx) + Math.abs(pointer.y - pointer.sy) > 0.004;
    // Only the gap after a drawn frame says what drawing costs.
    if (drew) slowFrames = raw > 0.034 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    drew = moving || now - drawnAt >= restEvery;
    if (drew) {
      drawnAt = now;
      drawn.hero = current.hero;
      drawn.story = current.story;
      render();
    }

    // Sustained slow frames: trade resolution for smoothness, once.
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

  // Compile the symbol's shaders off the main thread before the first frame.
  await renderer.compileAsync(scene, camera);

  document.documentElement.classList.add("has-opening");
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.parentElement!);
  // The slots move with the panel and with late fonts.
  const panel = document.querySelector(".story__sticky");
  if (panel) resizeObserver.observe(panel);
  document.fonts?.ready.then(() => resize());
  resize();
  // Reduced motion keeps the still story, which uses the photographs.
  // The files come down while the page is quiet; building them waits for the
  // visitor to move, since nothing of theirs shows before that.
  if (!REDUCED_MOTION) {
    whenNeeded(prefetchProducts);
    onFirstMove(() => void loadProducts());
  }

  // The 1px inset: a stage that only touches the screen's edge (where "skip to
  // the products" lands) is not on screen and draws nothing.
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { rootMargin: "-1px 0px" },
  );
  io.observe(canvas.parentElement!);
  start();

  function onVisibilityChange() {
    if (document.hidden) stop();
    else if (visible) start();
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  return {
    setTimeline(hero: number, story: number) {
      current.hero = THREE.MathUtils.clamp(hero, 0, 1);
      current.story = THREE.MathUtils.clamp(story, 0, 1);
    },
    destroy() {
      destroyed = true;
      stop();
      resizeObserver.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      geometry.dispose();
      glass.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      products?.dispose();
      drop.dispose();
      opening.dispose();
      environment?.dispose();
      renderer.dispose();
    },
  };
}
