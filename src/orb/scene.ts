import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildRibbonGeometry } from "./ribbonGeometry";

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface OrbScene {
  setScrollProgress(p: number): void;
  setLayout(desktop: boolean): void;
  destroy(): void;
}

export function createOrbScene(canvas: HTMLCanvasElement): OrbScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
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

  let targetX = window.innerWidth > 900 ? 1.9 : 0;
  let currentX = targetX;
  orbGroup.position.x = currentX;

  let scrollProgress = 0;
  let visible = true;
  let rafId = 0;
  let cameraBaseZ = 9;
  // World-space gap between the orb's own lower edge and the reflection
  // puddle's near edge; tuned separately per layout in resize() below.
  let groundGap = 1.1;
  // On wide layouts the orb's own silhouette already bleeds past the
  // bottom of the frustum, leaving no room below it for a separated floor
  // reflection. Nudging the resting position up a little opens a sliver
  // of room for the puddle without touching the intentional bleed off the
  // right/top edges.
  let baseY = 0;
  // Vertical squash of the reflection puddle; smaller on narrow/stacked
  // layouts so it stays short enough to clear the subhead/eyebrow copy
  // that sits close below the orb there.
  let reflectionSquash = 0.16;
  const clock = new THREE.Clock();

  function resize() {
    const stage = canvas.parentElement!;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    // On wide/desktop frames the orb intentionally bleeds past the right
    // edge at a fixed distance. On narrow/portrait frames the frustum's
    // horizontal half-width shrinks with aspect, so pull the camera back
    // enough that the whole ribbon silhouette (and its central opening)
    // stays readable instead of cropping into abstract drapery.
    const aspect = width / height;
    if (aspect >= 1) {
      cameraBaseZ = 9;
      groundGap = 0.3;
      baseY = 0.5;
      reflectionSquash = 0.16;
    } else {
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const margin = 0.82;
      cameraBaseZ = Math.max(9, (ORB_RADIUS * orbGroup.scale.x) / (margin * Math.tan(halfFov) * aspect));
      // Stacked mobile layout puts the headline, subhead and eyebrow copy
      // close below the orb, so the puddle needs a much shorter leash AND
      // a shorter body than on desktop.
      groundGap = -0.18;
      baseY = 0;
      reflectionSquash = 0.047;
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.parentElement!);
  resize();

  function animate() {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    currentX += (targetX - currentX) * 0.06;
    orbGroup.position.x = currentX;

    if (!REDUCED_MOTION) {
      orbGroup.rotation.y += dt * 0.09;
      orbGroup.rotation.x = Math.sin(t * 0.18) * 0.06;
      orbGroup.position.y = baseY + Math.sin(t * 0.35) * 0.12;
    } else {
      orbGroup.position.y = baseY;
    }

    // Scroll-driven narrative: rotate further and pull the camera slightly
    // closer as the visitor moves through the three story beats.
    orbGroup.rotation.z = scrollProgress * 0.9;
    camera.position.z = cameraBaseZ - scrollProgress * 1.4;
    camera.position.y = scrollProgress * -0.25;
    orbGroup.scale.setScalar(1.55 + scrollProgress * 0.18);

    const reflectionHalfHeight = -localBottomY * orbGroup.scale.y * reflectionSquash;
    const orbBottom = orbGroup.position.y + localBottomY * orbGroup.scale.y;
    const reflectionTop = orbBottom - groundGap;
    reflectionGroup.position.set(orbGroup.position.x, reflectionTop - reflectionHalfHeight, orbGroup.position.z);
    // Only copy the spin around the vertical axis: that preserves the
    // reflection's Y-extent, so the local-Y squash below keeps flattening
    // against true world-vertical instead of drifting as the orb wobbles.
    reflectionGroup.rotation.set(0, orbGroup.rotation.y, 0);
    reflectionGroup.scale.set(orbGroup.scale.x, -orbGroup.scale.y * reflectionSquash, orbGroup.scale.z);

    const warmth = 1 - scrollProgress * 0.25;
    key.intensity = 2.2 * warmth;
    rim.intensity = 1.1 * (1 + scrollProgress * 0.3);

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
    setScrollProgress(p: number) {
      scrollProgress = THREE.MathUtils.clamp(p, 0, 1);
    },
    setLayout(desktop: boolean) {
      targetX = desktop ? 1.9 : 0;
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
