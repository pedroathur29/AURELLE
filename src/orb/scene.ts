import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildRibbonGeometry } from "./ribbonGeometry";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface OrbScene {
  /** hero: 0 at the top, 1 when the story starts. story: 0..1 through it. */
  setTimeline(hero: number, story: number): void;
  destroy(): void;
}

export function createOrbScene(canvas: HTMLCanvasElement): OrbScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth > 900 ? 1.75 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const hemi = new THREE.HemisphereLight(0xfff1e4, 0xcf9a86, 0.85);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffc9a0, 2.6);
  key.position.set(4, 5, 6);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xe8829a, 2.0);
  rim.position.set(-5, -2, -4);
  scene.add(rim);

  const blushFill = new THREE.PointLight(0xf2a0ae, 10, 12, 2);
  blushFill.position.set(-2.5, -2, 3);
  scene.add(blushFill);

  const champagneFill = new THREE.PointLight(0xf6cf8e, 8, 12, 2);
  champagneFill.position.set(3, -2.5, 2);
  scene.add(champagneFill);

  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-3, 2, 4);
  scene.add(fill);

  const orbGroup = new THREE.Group();
  scene.add(orbGroup);

  const baseMaterialParams: THREE.MeshPhysicalMaterialParameters = {
    roughness: 0.14,
    metalness: 0,
    transmission: 0.92,
    thickness: 1.4,
    ior: 1.42,
    clearcoat: 0.6,
    clearcoatRoughness: 0.22,
    iridescence: 0.4,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [100, 400],
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.98,
  };

  const ribbonA = new THREE.Mesh(
    buildRibbonGeometry({
      radius: 1.55,
      pathSegments: 220,
      radialSegments: 36,
      width: 0.62,
      thickness: 0.16,
      tilt: new THREE.Euler(THREE.MathUtils.degToRad(-16), THREE.MathUtils.degToRad(38), THREE.MathUtils.degToRad(8)),
      wobbleAmp: 0.045,
      wobbleFreq: 2,
      wobblePhase: 0.4,
      waveAmp: 0.1,
      waveFreq: 1,
      wavePhase: 0.6,
      widthTaper: [0.62, 1],
      taperFreq: 1,
    }),
    new THREE.MeshPhysicalMaterial({ ...baseMaterialParams, color: 0xf3cfd2 }),
  );

  const ribbonB = new THREE.Mesh(
    buildRibbonGeometry({
      radius: 1.48,
      pathSegments: 220,
      radialSegments: 36,
      width: 0.58,
      thickness: 0.15,
      tilt: new THREE.Euler(THREE.MathUtils.degToRad(68), THREE.MathUtils.degToRad(-22), THREE.MathUtils.degToRad(-14)),
      wobbleAmp: 0.04,
      wobbleFreq: 2,
      wobblePhase: 2.1,
      waveAmp: 0.09,
      waveFreq: 1,
      wavePhase: 1.8,
      widthTaper: [0.6, 1],
      taperFreq: 1,
    }),
    new THREE.MeshPhysicalMaterial({ ...baseMaterialParams, color: 0xf2dcae }),
  );

  orbGroup.add(ribbonA, ribbonB);
  orbGroup.scale.setScalar(1.55);

  // The true local-space vertical extent of the ribbons (not a hand-tuned
  // guess): used to anchor the floor reflection right at the orb's actual
  // rendered lower edge instead of an approximate bounding radius.
  ribbonA.geometry.computeBoundingBox();
  ribbonB.geometry.computeBoundingBox();
  const localBottomY = Math.min(ribbonA.geometry.boundingBox!.min.y, ribbonB.geometry.boundingBox!.min.y);

  // A faint, soft mirror of the orb standing in for a floor reflection: a
  // duller, flatter copy of the same ribbons, flipped and squashed thin so
  // it reads as a puddle rather than a second copy of the ribbons. The gap
  // between the orb and the puddle is tuned per layout (see `groundGap` in
  // resize()): on wide layouts the hero text sits beside the orb, so the
  // gap only needs to clear the ribbons; on narrow/stacked layouts the
  // headline sits directly below the orb, so the gap must stay small
  // enough that the puddle doesn't reach the text.
  // Deliberately NOT spread from baseMaterialParams: that material's
  // transmission/thickness/ior make it render as actual refractive glass,
  // which samples whatever is behind it and defeats simple repositioning.
  // The puddle needs a plain diffuse material so it behaves like flat,
  // low-opacity paint sitting on a floor.
  const reflectionMaterialParams: THREE.MeshPhysicalMaterialParameters = {
    roughness: 0.6,
    metalness: 0,
    transmission: 0,
    thickness: 0,
    clearcoat: 0,
    iridescence: 0,
    envMapIntensity: 0.25,
    // The squash scale below is negative (a mirror flip), which reverses
    // triangle winding — DoubleSide keeps the puddle visible despite that.
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
  };
  const reflectionGroup = new THREE.Group();
  reflectionGroup.add(
    new THREE.Mesh(ribbonA.geometry, new THREE.MeshPhysicalMaterial({ ...reflectionMaterialParams, color: 0xf3cfd2 })),
    new THREE.Mesh(ribbonB.geometry, new THREE.MeshPhysicalMaterial({ ...reflectionMaterialParams, color: 0xf2dcae })),
  );
  scene.add(reflectionGroup);

  // Approximate world-space bounding radius of the orb (outer ring radius +
  // cross-section width), used to keep it legible on narrow aspect ratios.
  const ORB_RADIUS = 1.55 + 0.62;

  // A pose is where the orb sits on screen: centre (cx, cy) as fractions of
  // the viewport, radius r in pixels, plus how far its two ribbons open.
  // The camera distance is derived from r, so "closer" is a real dolly-in.
  interface Pose {
    cx: number;
    cy: number;
    r: number;
    spread: number;
  }

  const ORB_SCALE = 1.55;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const target = { hero: 0, story: 0 };
  const current = { hero: 0, story: 0 };
  let started = false;
  let width = 1;
  let height = 1;
  let visible = true;
  let rafId = 0;
  let idleSpin = 0;
  // Floor-reflection tuning for the hero, set per layout in resize().
  let groundGap = 0.3;
  let reflectionSquash = 0.16;
  let poses: [Pose, Pose, Pose, Pose];
  const clock = new THREE.Clock();

  function resize() {
    const stage = canvas.parentElement!;
    width = stage.clientWidth;
    height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const aspect = width / height;
    const radius = ORB_RADIUS * ORB_SCALE;
    const px = (distance: number) => (radius / (distance * tanHalfFov)) * (height / 2);

    // Hero: wide frames let the orb bleed off the right edge; narrow ones
    // pull the camera back until the whole silhouette fits.
    let hero: Pose;
    if (aspect >= 1) {
      const halfH = 9 * tanHalfFov;
      const x = width > 900 ? 1.9 : 0;
      hero = { cx: 0.5 + x / (2 * halfH * aspect), cy: 0.5 - 0.5 / (2 * halfH), r: px(9), spread: 0 };
      groundGap = 0.3;
      reflectionSquash = 0.16;
    } else {
      const distance = Math.max(9, radius / (0.82 * tanHalfFov * aspect));
      hero = { cx: 0.5, cy: 0.5, r: px(distance), spread: 0 };
      groundGap = -0.18;
      reflectionSquash = 0.047;
    }

    poses =
      aspect >= 1
        ? [
            hero,
            { cx: 0.5, cy: 0.52, r: Math.min(0.31 * height, 0.2 * width), spread: 0 },
            { cx: 0.65, cy: 0.5, r: Math.min(0.54 * height, 0.33 * width), spread: 1 },
            { cx: 0.72, cy: 0.5, r: Math.min(0.23 * height, 0.15 * width), spread: 0 },
          ]
        : [
            hero,
            { cx: 0.5, cy: 0.42, r: Math.min(0.4 * width, 0.25 * height), spread: 0 },
            { cx: 0.5, cy: 0.4, r: Math.min(0.64 * width, 0.31 * height), spread: 1 },
            { cx: 0.69, cy: 0.31, r: Math.min(0.28 * width, 0.15 * height), spread: 0 },
          ];
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.parentElement!);
  resize();

  const ease = (from: number, to: number, v: number) => THREE.MathUtils.smoothstep(v, from, to);
  const mix = (a: Pose, b: Pose, t: number): Pose => ({
    cx: THREE.MathUtils.lerp(a.cx, b.cx, t),
    cy: THREE.MathUtils.lerp(a.cy, b.cy, t),
    r: THREE.MathUtils.lerp(a.r, b.r, t),
    spread: THREE.MathUtils.lerp(a.spread, b.spread, t),
  });

  function animate() {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // Light damping hides wheel steps without detaching from the scroll.
    const k = started ? 1 - Math.exp(-dt * 10) : 1;
    started = true;
    current.hero += (target.hero - current.hero) * k;
    current.story += (target.story - current.story) * k;
    const h = current.hero;
    const p = current.story;

    const [hero, nature, science, balance] = poses;
    let pose = mix(hero, nature, ease(0, 1, h));
    pose = mix(pose, science, ease(0.18, 0.48, p));
    pose = mix(pose, balance, ease(0.6, 0.86, p));

    const distance = (ORB_RADIUS * ORB_SCALE * (height / 2)) / (pose.r * tanHalfFov);
    camera.position.z = distance;
    const halfH = distance * tanHalfFov;
    const bob = REDUCED_MOTION ? 0 : Math.sin(t * 0.55) * 0.009 * halfH * 2;
    orbGroup.position.set(
      (pose.cx * 2 - 1) * halfH * camera.aspect,
      (1 - pose.cy * 2) * halfH + bob,
      0,
    );
    orbGroup.scale.setScalar(ORB_SCALE);

    if (!REDUCED_MOTION) idleSpin += dt * 0.09;
    orbGroup.rotation.set(
      REDUCED_MOTION ? 0 : Math.sin(t * 0.18) * 0.06,
      idleSpin + p * Math.PI * 0.8,
      p * 0.6,
    );

    // The two ribbons turn against each other to show the layers inside.
    ribbonA.rotation.x = pose.spread * 0.5;
    ribbonB.rotation.y = pose.spread * -0.65;
    ribbonA.position.z = pose.spread * 0.28;
    ribbonB.position.z = pose.spread * -0.28;

    const floor = 1 - ease(0, 0.45, h);
    reflectionGroup.visible = floor > 0.01;
    for (const mesh of reflectionGroup.children as THREE.Mesh[]) {
      (mesh.material as THREE.MeshPhysicalMaterial).opacity = 0.55 * floor;
    }
    const reflectionHalfHeight = -localBottomY * ORB_SCALE * reflectionSquash;
    const reflectionTop = orbGroup.position.y + localBottomY * ORB_SCALE - groundGap;
    reflectionGroup.position.set(orbGroup.position.x, reflectionTop - reflectionHalfHeight, 0);
    // Only the vertical spin: it keeps the squash aligned with world-vertical.
    reflectionGroup.rotation.set(0, orbGroup.rotation.y, 0);
    reflectionGroup.scale.set(ORB_SCALE, -ORB_SCALE * reflectionSquash, ORB_SCALE);

    key.intensity = 2.2 * (1 - p * 0.25);
    rim.intensity = 1.1 * (1 + p * 0.3);

    renderer.render(scene, camera);
  }

  function start() {
    if (!rafId) animate();
  }
  function stop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { threshold: 0 },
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
      target.hero = THREE.MathUtils.clamp(hero, 0, 1);
      target.story = THREE.MathUtils.clamp(story, 0, 1);
    },
    destroy() {
      stop();
      resizeObserver.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      renderer.dispose();
    },
  };
}
