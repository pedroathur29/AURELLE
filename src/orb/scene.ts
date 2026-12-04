import * as THREE from "three";
import { buildSymbolGeometry, SYMBOL_RADIUS } from "./symbolGeometry";
import { createPearlGlass } from "./pearlGlass";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  const geometry = buildSymbolGeometry(light ? 150 : 240, light ? 10 : 18);
  const glass = createPearlGlass(geometry);
  scene.add(glass.group);

  const shadow = createShadow();
  scene.add(shadow.sprite);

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

  function compose() {
    const wide = width / height >= 1;
    // The hero keeps the 3/4 view of the reference photograph.
    const base = { fov: 30, az: 0, el: 0.1, rx: 0.06, ry: -0.62, rz: 0.05, light: 0, shadow: 1 };
    const side = width > 900;
    // Phone held sideways: smaller symbol, clear of the header and the text.
    const short = wide && height <= 500;
    shots = {
      hero: short
        ? { ...base, cx: 0.74, cy: 0.55, r: Math.min(0.3 * height, 0.18 * width) }
        : wide
          ? { ...base, cx: side ? 0.72 : 0.7, cy: 0.5, r: Math.min(0.43 * height, 0.27 * width) }
          : // Upright: the symbol owns the top of the screen, the text the rest.
            { ...base, cx: 0.5, cy: 0.29, r: Math.min(0.3 * width, 0.15 * height) },
      nature: {
        ...base,
        cx: wide ? 0.58 : 0.5,
        cy: wide ? 0.5 : 0.41,
        r: wide ? Math.min(0.33 * height, 0.22 * width) : Math.min(0.42 * width, 0.24 * height),
        ry: -0.42,
        rz: 0,
      },
      // Close and wide-angled, looking down and along the inside of the band.
      science: {
        cx: wide ? 0.31 : 0.58,
        cy: wide ? 0.52 : 0.4,
        r: wide ? Math.min(0.7 * height, 0.4 * width) : Math.min(0.78 * width, 0.36 * height),
        fov: 46,
        az: 0.75,
        el: 0.42,
        rx: 0.35,
        ry: 0.55,
        rz: -0.5,
        light: 1,
        shadow: 0,
      },
      orbit: {
        cx: wide ? 0.33 : 0.44,
        cy: wide ? 0.48 : 0.4,
        r: wide ? Math.min(0.52 * height, 0.31 * width) : Math.min(0.66 * width, 0.31 * height),
        fov: 44,
        az: -0.55,
        el: 0.2,
        rx: -0.2,
        ry: 1.35,
        rz: -1.5,
        light: 0.6,
        shadow: 0,
      },
      // Far, almost flat lens, front on and at rest above the closing words.
      balance: {
        cx: 0.5,
        cy: short ? 0.31 : wide ? 0.32 : 0.3,
        r: short ? 0.12 * height : wide ? Math.min(0.23 * height, 0.17 * width) : Math.min(0.3 * width, 0.16 * height),
        fov: 24,
        az: 0,
        el: 0.05,
        rx: 0,
        ry: -0.58,
        rz: 0.05,
        light: 0.2,
        shadow: 0.6,
      },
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
    // A slow push-in keeps the first act alive; wide screens have the room.
    if (width > height) {
      const push = ease(0, 0.22, p);
      shot.r *= 1 + 0.16 * push;
      shot.az -= 0.16 * push;
    }
    shot = mix(shot, shots.science, ease(0.18, 0.38, p));
    shot = mix(shot, shots.orbit, ease(0.4, 0.6, p));
    shot = mix(shot, shots.balance, ease(0.6, 0.8, p));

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

    const float = REDUCED_MOTION ? 0 : 1;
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

    renderer.render(scene, camera);
  }

  function resize() {
    const stage = canvas.parentElement!;
    width = stage.clientWidth || 1;
    height = stage.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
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
      renderer.dispose();
    },
  };
}
