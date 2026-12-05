import * as THREE from "three";
import { buildSymbolGeometry, SYMBOL_RADIUS } from "./symbolGeometry";
import { createPearlGlass } from "./pearlGlass";
import { studioEnvironment } from "./studio";
import { createProducts } from "./products";
import { actAt, ACTS, FINALE, smooth } from "../storyTimeline";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Height of the slim fixed header on phones, in pixels. */
const HEADER = 62;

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
  let layout = { cx: 0.5, cy: 0.53, size: 0.56 };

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
  let shots: { hero: Shot; nature: Shot; science: Shot; orbit: Shot; balance: Shot };

  /*
   * Upright screens: the package gets the band between the fixed header and
   * the notes below it (CSS places those), sized to fit with room for its
   * gesture, so it never stands on any text.
   */
  function uprightStage() {
    const notes = document.querySelector<HTMLElement>(".story__focus");
    const floor = (notes?.offsetTop || height * 0.52) - 14;
    // 1.19: arrival growth, the lifted pipette and the contact shadow.
    const size = Math.min(0.36, (0.62 * width) / height, (floor - HEADER) / height / 1.19);
    return { cx: 0.5, cy: floor / height - size * 0.58, size };
  }

  function compose() {
    const wide = width / height >= 1;
    // The hero keeps the 3/4 view of the reference photograph.
    const base = { fov: 30, az: 0, el: 0.1, rx: 0.06, ry: -0.62, rz: 0.05, light: 0, shadow: 1 };
    const side = width > 900;
    // Phone held sideways: smaller symbol, clear of the header and the text.
    const short = wide && height <= 500;
    const portrait = !wide;
    const aside: Shot = {
      ...base,
      cx: short ? 0.9 : portrait ? 0.84 : 0.83,
      // Upright, the symbol also stays below the header when it comes back.
      cy: short ? 0.3 : portrait ? Math.max(0.14, (HEADER + Math.min(0.1 * width, 0.05 * height)) / height) : 0.24,
      r: short ? 0.1 * height : portrait ? Math.min(0.1 * width, 0.05 * height) : Math.min(0.085 * height, 0.06 * width),
      light: 0.2,
      shadow: 0,
    };
    // The closing invitation: the symbol, small, crowns the brand's line.
    const finale = short
      ? { cx: 0.5, cy: 0.2, r: 0.075 * height }
      : portrait
        ? { cx: 0.5, cy: 0.27, r: Math.min(0.085 * width, 0.045 * height) }
        : { cx: 0.5, cy: 0.27, r: Math.min(0.065 * height, 0.05 * width) };
    // Where the product in focus stands (screen fractions; size in heights).
    layout = short
      ? { cx: 0.5, cy: 0.55, size: 0.66 }
      : portrait
        ? uprightStage()
        : { cx: 0.5, cy: 0.52, size: Math.min(0.58, (0.3 * width) / height) };
    shots = {
      hero: short
        ? { ...base, cx: 0.74, cy: 0.55, r: Math.min(0.3 * height, 0.18 * width) }
        : wide
          ? { ...base, cx: side ? 0.72 : 0.7, cy: 0.5, r: Math.min(0.43 * height, 0.27 * width) }
          : // Upright: the symbol owns the top of the screen, the text the rest.
            { ...base, cx: 0.5, cy: 0.29, r: Math.min(0.3 * width, 0.15 * height) },
      // In the story the symbol steps aside, small and nearly still: the
      // products lead. It drifts a little between acts and turns gently.
      nature: { ...aside, ry: -0.5 },
      science: { ...aside, cx: aside.cx - 0.01, cy: aside.cy - 0.01, rx: 0.16, ry: -0.18, az: 0.18 },
      orbit: { ...aside, ry: -0.78, rz: 0.12 },
      balance: { ...aside, ...finale, ry: -0.58 },
    };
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
    let shot = mix(shots.hero, shots.nature, ease(0, 1, h));
    shot = mix(shot, shots.science, ease(ACTS[1][0], ACTS[1][1] + 0.03, p));
    shot = mix(shot, shots.orbit, ease(ACTS[2][0], ACTS[2][1] + 0.03, p));
    shot = mix(shot, shots.balance, ease(ACTS[3][2], FINALE[1], p));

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

    // Once aside, the symbol floats less: it accompanies, it does not lead.
    const float = REDUCED_MOTION ? 0 : 1 - 0.6 * h;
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
   * One package at a time, large enough to read. While it holds, the scroll
   * turns it slowly, draws it a little closer and plays its own gesture; it
   * arrives from the right and leaves to the left, and it is gone before the
   * next one comes, so no package ever shows through another.
   */
  const TURN: Record<number, [from: number, to: number]> = {
    0: [-0.85, 0.15],
    1: [-0.7, 0.25],
    2: [-0.95, 0.05],
    3: [-0.6, 0.3],
  };
  function placeProducts(h: number, p: number) {
    const aspect = width / height;
    // Rises in as the hero scrolls away.
    const intro = ease(0.45, 1, h);
    const float = REDUCED_MOTION ? 0 : 1;
    products.models.forEach((model, i) => {
      const act = actAt(i, p);
      const arrive = i === 0 ? intro : act.enter;
      const o = arrive * (1 - act.leave);
      model.setOpacity(o);
      if (o <= 0.01) return;
      const eased = smooth(0, 1, act.t);
      // Alone on stage, the low jar may stand a little taller than in the row.
      const tall = Math.max(model.height, 0.66);
      const size = layout.size * tall * (0.95 + 0.05 * arrive) * (1 + 0.07 * eased);
      const bob = float * Math.sin(elapsed * 0.8 + i * 1.7) * 0.003;
      // Offsets in screen heights: in from the right, out to the left.
      const dx = (1 - arrive) * 0.07 - act.leave * 0.07;
      // Upright, the first package settles in place instead of rising from the
      // foot of the screen, which would carry it across the words there.
      const rise = i === 0 && aspect >= 1 ? 0.35 : 0.025;
      const dy = (1 - arrive) * rise - act.leave * 0.02 + bob;

      model.pivot.position.set(
        ((layout.cx - 0.5) * aspect + dx) * VIEW,
        (0.5 - layout.cy - dy) * VIEW,
        -act.leave * 0.8,
      );
      model.pivot.scale.setScalar(size * VIEW);
      const [from, to] = TURN[i];
      model.pivot.rotation.set(
        0,
        THREE.MathUtils.lerp(from, to, eased) + (1 - arrive) * 0.35,
        // The tube leans in, as if offered; the others stay upright.
        i === 3 ? -0.11 * act.gesture : 0,
      );
      model.setGesture(act.gesture);
    });
  }

  function resize() {
    const stage = canvas.parentElement!;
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
