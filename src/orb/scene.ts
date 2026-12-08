import * as THREE from "three";
import { buildSymbolGeometry, SYMBOL_RADIUS } from "./symbolGeometry";
import { createPearlGlass } from "./pearlGlass";
import { studioEnvironment } from "./studio";
import { createProducts, prefetchProducts, type ProductModel } from "./products";
import { createDrop } from "./drop";
import { breathe, onFirstMove, whenNeeded } from "../idle";
import { holdAt, passage, pipetteOut, smooth, travel } from "../storyTimeline";
import { heroFrame, measureStage, type Box, type StageBoxes } from "../storyStage";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * Each act poses its package differently: standing in water, tipped on the
 * bench, seen from above, laid across the sunlight; and turns it over its own
 * span of angles, keeping the label towards the reader. `mirror` is how much
 * the surface under it reflects.
 */
const POSES = [
  { lean: 0, nod: 0.02, from: -0.28, to: 0.24, mirror: 0.42 },
  { lean: 0.16, nod: 0.04, from: -0.4, to: 0.34, mirror: 0.2 },
  { lean: 0, nod: 0.34, from: -0.5, to: 0.2, mirror: 0 },
  { lean: -0.3, nod: 0.02, from: -0.34, to: 0.34, mirror: 0 },
];
/*
 * Between scenes that never share the stage (hero to the first package, the
 * last package to the symbol) the screen pans: one
 * leaves upwards while the next rises right behind it, on the same curve, this
 * many screen heights apart. So the stage is never empty and they never touch.
 */
const PAN = 1.05;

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
const LIGHTS: Lighting[] = [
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

  const geometry = buildSymbolGeometry(light ? 150 : 240, light ? 10 : 18);
  const glass = createPearlGlass(geometry);
  scene.add(glass.group);
  // For the close the same ribbon opens into a tunnel of itself, which the
  // camera flies through. Farther rings are drawn first.
  const tunnel: THREE.Object3D[] = [];
  const rings = REDUCED_MOTION ? 0 : light ? 5 : 8;
  for (let k = 1; k <= rings; k++) {
    const ring = glass.group.clone();
    ring.children.forEach((mesh, side) => (mesh.renderOrder = (rings - k) * 2 + side + 1));
    ring.visible = false;
    tunnel.push(ring);
    scene.add(ring);
  }
  glass.group.children.forEach((mesh, side) => (mesh.renderOrder = rings * 2 + side + 1));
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
   * The packages are not in the first screen: their studio, files, shaders
   * and textures are prepared after it, one step at a time, so no single step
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

  const target = { hero: 0, story: 0 };
  const current = { hero: 0, story: 0 };
  let started = false;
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
  let shots: { hero: Shot; gone: Shot; rising: Shot; alone: Shot };
  const lightParts = LIGHTS.map((l) => ({ ...l, tint: new THREE.Color(l.colour), rimTint: new THREE.Color(l.rimColour) }));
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
    // back once, alone, in its own pause, and leaves before they return.
    const box = boxes?.symbol;
    const alone: Shot =
      box && box.h > 0
        ? { ...base, cx: (box.x + box.w / 2) / width, cy: (box.y + box.h / 2) / height, r: box.h / 2, ry: -0.5, light: 0.15, shadow: 0 }
        : { ...hero, cx: 0.5, cy: 0.42, shadow: 0 };
    const gone: Shot = { ...hero, cy: hero.cy - PAN, r: hero.r * 0.8, ry: 0.5, shadow: 0 };
    const rising: Shot = { ...alone, cy: alone.cy + PAN, r: alone.r * 0.85, ry: -0.95, rx: 0.34 };
    hero.light = 0.22;
    shots = { hero, gone, rising, alone };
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
    // Leaves as the first package rises; comes back as the last one leaves.
    const away = ease(0, 1, h);
    const back = travel(3, p);
    let shot = mix(shots.hero, shots.gone, away);
    // It does not leave from there: the camera goes through it (see dive).
    if (back > 0) shot = mix(shots.rising, shots.alone, back);
    glass.group.visible = back > 0 || away < 1;

    // The opening: the symbol turns into place once, then follows the cursor.
    const opening = (1 - away) * (back > 0 ? 0 : 1);
    const intro = REDUCED_MOTION ? 1 : THREE.MathUtils.smoothstep(elapsed, 0.15, 2.6);
    shot.r *= 1 - (1 - intro) * 0.1 * opening;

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
    const float = REDUCED_MOTION ? 0 : 1;
    const turning = back > 0 && !REDUCED_MOTION ? Math.max(0, p - 0.76) * 5 : 0;
    glass.group.position.y = float * Math.sin(elapsed * 0.7) * 0.09;
    glass.group.rotation.set(
      shot.rx + opening * pointer.sy * 0.09 + float * Math.sin(elapsed * 0.31) * 0.06,
      shot.ry + turning + opening * (pointer.sx * 0.15 - (1 - intro) * 1.05) + float * Math.sin(elapsed * 0.23) * 0.16,
      shot.rz + float * Math.sin(elapsed * 0.19) * 0.04,
    );
    glass.uniforms.uLight.value = shot.light;

    dive(p, distance, shot);

    // The contact shadow tightens as the symbol drifts down towards it.
    shadow.sprite.position.set(0.55, -SYMBOL_RADIUS - 0.12, 0);
    shadow.material.opacity = shot.shadow * (1 - float * Math.sin(elapsed * 0.7) * 0.15);
    shadow.sprite.visible = glass.group.visible && passage(4, p) === 0;

    const exposure = setLight(p);

    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    placeProducts(h, p);
    placeClose(p);
    // Nothing of theirs on screen (the hero, the symbol's pause): no pass.
    if (!staged || !products?.models.some((m) => m.pivot.visible)) return;
    // Products only: a filmic curve keeps the highlights on glass, metal and
    // white plastic from clipping; the symbol keeps its own tuned shading.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = exposure;
    renderer.render(productScene, productCamera);
    renderer.toneMapping = THREE.NoToneMapping;
  }

  /*
   * The camera turns to face the ring, the ring opens
   * into a tunnel of itself, and the scroll flies the camera through it.
   */
  function dive(p: number, distance: number, shot: Shot) {
    const u = Math.min(1, Math.max(0, (p - 0.8) / 0.145));
    const going = u > 0 && u < 1;
    tunnel.forEach((ring) => (ring.visible = going));
    if (u <= 0 || travel(3, p) < 1) return;
    glass.group.visible = u < 1;
    const turn = smooth(0, 0.34, u);
    const open = smooth(0.02, 0.42, u);
    const gap = 2.3;
    const end = -(tunnel.length * gap + 3);
    const z = THREE.MathUtils.lerp(distance * Math.cos(shot.el), end, Math.pow(smooth(0.06, 1, u), 1.15));
    camera.setViewOffset(width, height, (0.5 - shot.cx) * width * (1 - turn), (0.5 - shot.cy) * height * (1 - turn), width, height);
    camera.fov = shot.fov + 48 * smooth(0.1, 0.7, u);
    camera.updateProjectionMatrix();
    camera.position.set(0, distance * Math.sin(shot.el) * (1 - turn), z);
    camera.lookAt(0, 0, THREE.MathUtils.lerp(0, z - 10, turn));
    glass.group.position.y *= 1 - turn;
    const r = glass.group.rotation;
    r.set(r.x * (1 - turn), r.y * (1 - turn), r.z * (1 - turn) + u * 1.6);
    glass.uniforms.uLight.value = 0.15 + 0.85 * smooth(0.3, 0.9, u);
    tunnel.forEach((ring, k) => {
      const n = k + 1;
      ring.position.set(0, 0, -n * gap * open);
      ring.rotation.set(r.x, r.y, r.z + n * 0.52 * open + elapsed * 0.06 * (n % 2 ? 1 : -1));
      ring.scale.setScalar(1 + Math.sin(n * 1.9) * 0.08 * open);
    });
  }

  /*
   * Out of the light at the end of the tunnel the four packages come towards
   * the reader and stand for the close: in a row, or two by two upright.
   */
  function placeClose(p: number) {
    if (!staged || !products || products.models.length < 4) return;
    const upright = width / height < 1;
    const float = REDUCED_MOTION ? 0 : 1;
    products.models.forEach((model, i) => {
      const here = smooth(0.915 + i * 0.01, 0.96 + i * 0.012, p);
      if (here <= 0) return;
      const base = upright ? Math.min(height * 0.23, width * 0.5) : Math.min(height * 0.43, width * 0.27);
      const x = lerp(width / 2, upright ? width * (0.29 + (i % 2) * 0.42) : width * (0.5 + (i - 1.5) * 0.19), here);
      const foot = lerp(height * 0.55, upright ? height * (i < 2 ? 0.52 : 0.78) : height * 0.775, here);
      const size = base * model.height * lerp(0.08, 1, here);
      const bob = float * Math.sin(elapsed * 0.8 + i * 1.7) * 0.004;
      const unitsX = (x / width - 0.5) * (width / height) * VIEW;
      const unitsY = (0.5 - (foot - size / 2) / height - bob) * VIEW;
      const scale = (size / height) * VIEW;
      model.setOpacity(1);
      model.pivot.position.set(unitsX, unitsY, 0);
      model.pivot.scale.setScalar(scale);
      model.pivot.rotation.set(0.03, (1 - here) * (i - 1.5) * 2.2 - (i - 1.5) * 0.12, 0);
      model.setReflection(0.3 * here, unitsY - scale / 2);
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
   * The shortest trip that takes one package fully off an edge and brings the
   * next fully in from the opposite one: the further they went, the longer
   * the stage would stand empty. Both travel it together, so they stay apart.
   */
  function trip(i: number, axis: "x" | "y") {
    const [leaving, coming] = [i, i + 1].map((n) => {
      const model = products!.models[n];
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
  const dropFrom = new THREE.Vector3();
  const dropTo = new THREE.Vector3();
  // When the current run of drops began, on the scene's clock; -1 when none.
  let dripping = -1;

  /*
   * The packages travel as solid objects, never fading through one another.
   * Each passage moves in its own way: the water carries the first off
   * sideways as the second slides in, the second lifts away while the jar
   * surfaces from below, the jar slides off as the tube swings down from the
   * corner, and the tube rises out of the light with the symbol behind it.
   * Each package has the stage to itself.
   */
  function placeProducts(h: number, p: number) {
    // Nothing to place until the models have arrived.
    if (!staged || !products || products.models.length < 4 || !boxes || boxes.slots.length < 4) return;
    const float = REDUCED_MOTION ? 0 : 1;
    const t = [travel(0, p), travel(1, p), travel(2, p)];
    const trips = [trip(0, "x"), trip(1, "y"), trip(2, "x")];
    let showCast = false;

    products.models.forEach((model, i) => {
      const look = POSES[i];
      const hold = holdAt(i, p);
      const box = boxes!.slots[i];
      const turned = lerp(look.from, look.to, smooth(0, 1, hold.t));
      const pose: Pose = { ...fit(model, box, look.lean, look.nod), lean: look.lean, nod: look.nod, turn: turned };
      // It keeps coming slightly closer for as long as it is on stage.
      pose.size *= 0.94 + 0.06 * hold.t;

      const into = i === 0 ? 1 : t[i - 1];
      const out = i < 3 ? t[i] : travel(3, p);
      let shown = i === 0 ? out < 1 : into > 0 && out < 1;
      const mirror = look.mirror * (i === 0 ? ease(0.8, 1, h) : 1);

      if (i === 0) {
        // Rises out of the water right behind the departing symbol.
        const arrive = ease(0, 1, h);
        pose.y += (1 - arrive) * height * PAN;
        pose.turn -= (1 - arrive) * 0.9;
        pose.x -= out * trips[0];
        pose.lean += out * 0.4;
        pose.turn -= out * 1.2;
        shown &&= arrive > 0;
      } else if (i === 1) {
        pose.x += (1 - into) * trips[0];
        pose.lean += (1 - into) * 0.5;
        pose.turn += (1 - into) * 1.2;
        pose.y -= out * trips[1];
        pose.turn += out * 1.6;
      } else if (i === 2) {
        pose.y += (1 - into) * trips[1];
        pose.turn -= (1 - into) * 1.6;
        pose.x -= out * trips[2];
        pose.turn -= out * 1.4;
      } else {
        pose.x += (1 - into) * trips[2];
        pose.y -= (1 - into) * height * 0.28;
        pose.lean -= (1 - into) * 0.8;
        pose.turn += (1 - into) * 1.4;
        pose.y -= out * height * PAN;
        pose.lean += out * 0.35;
        pose.turn += out * 0.9;
        showCast = shown;
      }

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

    // Light damping hides wheel steps without detaching from the scroll.
    const k = started ? 1 - Math.exp(-dt * 7.5) : 1;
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

  // Compile the symbol's shaders off the main thread before the first frame.
  await renderer.compileAsync(scene, camera);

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
      environment?.dispose();
      renderer.dispose();
    },
  };
}
