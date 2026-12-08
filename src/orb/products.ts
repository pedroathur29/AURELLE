import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import modelsUrl from "../assets/products/aurelle-products.glb?url";

/*
 * The four AURELLE packages, modelled in Blender from the approved product
 * photographs (tools/blender/build_products.py) and exported as one
 * Draco-compressed GLB: bevelled profiles, thick frosted-glass shells,
 * liquid, dip tube and pipette, paper labels, satin and brushed champagne
 * metal, matte plastic with varied roughness, ambient occlusion baked into
 * vertex colours. Close-up review renders: tools/blender/render_closeups.py.
 * Each model is normalised to a height of 1 with its base at y = 0.
 */

export interface ProductModel {
  /** Pivot at the product's centre; the scene moves and turns this. */
  pivot: THREE.Group;
  /** Height relative to the tallest bottle, as in the photographs. */
  height: number;
  /** Widest side over height, to fit the package into a box. */
  aspect: number;
  /** The package seen again in the surface under it; added to the scene. */
  reflection: THREE.Group;
  /** strength 0..1; floor: the surface's height in scene units. */
  setReflection(strength: number, floor: number): void;
  setOpacity(o: number): void;
  /** 0..1: the package's own small gesture (pump, pipette, lid). */
  setGesture(g: number): void;
  /** The pipette is drawn out of the bottle, 0..1 (the serum only). */
  setAside(k: number): void;
  /** How much taller the package stands with it drawn out, in heights. */
  lift: number;
  /** Where the pipette's point is, in scene coordinates (the serum only). */
  tip(target: THREE.Vector3): THREE.Vector3;
  /** The bottle's opening, in scene coordinates (the serum only). */
  mouth(target: THREE.Vector3): THREE.Vector3;
  /** The bulb pressed and the liquid lit, both 0..1 (the serum only). */
  press(squeeze: number, glow: number): void;
}

const ORDER: [name: string, height: number][] = [
  ["gel", 1],
  ["serum", 0.92],
  ["hidratante", 0.6],
  ["protetor", 0.98],
];

/*
 * Frosted glass for the browser, without a transmission pass: a wall seen
 * edge-on is thicker glass, so it gets denser and catches more of the studio
 * (the outline that tells glass from plastic); where the wall faces the eye,
 * light scattered through the frosting lifts it with a soft warm glow.
 * Clear parts (pipette, dip tube) keep only the denser, brighter edge.
 */
function glassShading(material: THREE.Material, glow: THREE.Color, edge: number) {
  const m = material as THREE.MeshPhysicalMaterial;
  m.envMapIntensity = 1.35;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.glassGlow = { value: glow };
    shader.uniforms.glassEdge = { value: edge };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 glassGlow;\nuniform float glassEdge;\nvoid main() {")
      .replace(
        "#include <opaque_fragment>",
        `float facing = saturate( dot( geometryNormal, geometryViewDir ) );
        float rim = pow( 1.0 - facing, 2.2 );
        diffuseColor.a = clamp( mix( diffuseColor.a, diffuseColor.a * glassEdge, rim ), 0.0, 0.94 );
        outgoingLight += glassGlow * facing * facing + reflectedLight.indirectSpecular * rim * 0.6;
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `aurelle-glass-${edge}-${glow.getHexString()}`;
}

const FROSTED_GLOW = new THREE.Color(0.17, 0.16, 0.145);
const CLEAR_GLOW = new THREE.Color(0, 0, 0);

function contactShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  // A dense core where the base meets the ground, then a soft falloff: it
  // seats light glass on a light page.
  g.addColorStop(0, "rgba(92,68,50,0.62)");
  g.addColorStop(0.3, "rgba(92,68,50,0.3)");
  g.addColorStop(0.65, "rgba(92,68,50,0.08)");
  g.addColorStop(1, "rgba(92,68,50,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
}

const isFrosted = (name: string) => /_glass$/.test(name);
const isClear = (name: string) => /_(dip|rod|bulb)$/.test(name);

/*
 * A copy of a material for the mirror image: the same look, fading out with
 * the distance below the surface.
 */
function mirrored(source: THREE.Material, uniforms: Record<string, THREE.IUniform>) {
  const m = source.clone() as THREE.MeshStandardMaterial;
  if (isFrosted(m.name)) glassShading(m, FROSTED_GLOW, 2.6);
  else if (isClear(m.name)) glassShading(m, CLEAR_GLOW, 3.2);
  const shade = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    shade.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vWorldY;\nvoid main() {")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uFloor;\nuniform float uFade;\nuniform float uStrength;\nvarying float vWorldY;\nvoid main() {")
      .replace(
        "#include <dithering_fragment>",
        "gl_FragColor.a *= uStrength * pow(smoothstep(uFloor - uFade, uFloor, vWorldY), 1.6);\n#include <dithering_fragment>",
      );
  };
  m.customProgramCacheKey = () => "aurelle-mirror-" + key;
  m.transparent = true;
  m.depthWrite = false;
  return m;
}

function prepare(root: THREE.Object3D, height: number, anisotropy: number): ProductModel {
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());

  const holder = new THREE.Group();
  holder.add(root);
  root.scale.setScalar(1 / size.y);
  root.position.set(-((box.min.x + box.max.x) / 2) / size.y, -box.min.y / size.y, -((box.min.z + box.max.z) / 2) / size.y);

  const shadow = contactShadow();
  const width = Math.max(size.x, size.z) / size.y;
  shadow.scale.set(width * 1.75, width * 0.26, 1);
  shadow.position.y = 0.004;
  holder.add(shadow);

  const pivot = new THREE.Group();
  holder.position.y = -0.5;
  pivot.add(holder);

  const materials: { m: THREE.Material; opacity: number; transparent: boolean }[] = [];
  pivot.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
    // Materials such as the gold are shared in the file; each product fades
    // on its own, so it gets its own copies.
    const m = (mesh.material as THREE.Material).clone();
    mesh.material = m;
    // Labels are read at an angle as the products turn: keep them crisp.
    const map = (m as THREE.MeshStandardMaterial).map;
    if (map) map.anisotropy = Math.min(8, anisotropy);
    if (isFrosted(m.name)) glassShading(m, FROSTED_GLOW, 2.6);
    else if (isClear(m.name)) glassShading(m, CLEAR_GLOW, 3.2);
    if (m.transparent && mesh.isMesh) {
      // Glass over liquid: draw the liquid and inner parts first, the glass
      // shell on top, and let neither hide what is behind it.
      m.depthWrite = false;
      mesh.renderOrder = /liquid|inner/.test(mesh.name) ? 1 : 2;
    }
    materials.push({ m, opacity: m.opacity, transparent: m.transparent });
  });

  // The mirror image: a flipped copy of the package alone (no ground shadow),
  // drawn before everything else.
  const mirrorUniforms = { uFloor: { value: 0 }, uFade: { value: 1 }, uStrength: { value: 0 } };
  const image = pivot.clone(true);
  const sprites: THREE.Object3D[] = [];
  image.traverse((o) => {
    if ((o as THREE.Sprite).isSprite) sprites.push(o);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = mirrored(mesh.material as THREE.Material, mirrorUniforms);
    mesh.renderOrder = -1;
  });
  sprites.forEach((o) => o.removeFromParent());
  const reflection = new THREE.Group();
  reflection.add(image);
  reflection.scale.y = -1;
  reflection.visible = false;

  /*
   * Each package's gesture, in its own units (the file's, before the scale
   * to a height of 1): the pump head presses down, the pipette lifts out of
   * the serum, the jar's lid turns a quarter and rises. The tube's gesture is
   * a tilt of the whole package, set by the scene.
   */
  const unit = size.y;
  const moving = (names: string[]) =>
    names
      .map((n) => root.getObjectByName(n))
      .filter((o): o is THREE.Object3D => !!o)
      .map((o) => ({ o, x: o.position.x, y: o.position.y, z: o.position.z, ry: o.rotation.y }));
  const gestures: Record<string, () => (g: number) => void> = {
    gel: () => {
      const parts = moving(["gel_head", "gel_nozzle", "gel_nozzle_tip"]);
      return (g) => parts.forEach((p) => (p.o.position.y = p.y - g * 0.022 * unit));
    },
    serum: () => {
      const parts = moving(["serum_pipette", "serum_rod_inner", "serum_collar"]);
      return (g) => parts.forEach((p) => (p.o.position.y = p.y + g * 0.075 * unit));
    },
    hidratante: () => {
      const parts = moving(["hidratante_lid"]);
      return (g) =>
        parts.forEach((p) => {
          p.o.position.y = p.y + g * 0.05 * unit;
          p.o.rotation.y = p.ry + g * 0.9;
        });
    },
  };
  const setGesture = gestures[root.name]?.() ?? (() => {});

  // The pipette as one piece, so that it can be drawn out of the bottle: its
  // parts, the glass rod's lowest point and the bottle's opening, all in the
  // package's own units.
  const pipette = root.name === "serum" ? moving(["serum_pipette", "serum_rod_inner", "serum_collar"]) : [];
  const point = new THREE.Vector3();
  const rest = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const rod = pipette[1];
  const glass = root.getObjectByName("serum_glass") as THREE.Mesh | undefined;
  const bounds = (mesh: THREE.Mesh) => {
    mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox!;
  };
  // How far up it goes, in the package's own units: clear of the neck, with
  // room under the point for a drop to fall.
  let rise = 0;
  let filling: THREE.Mesh | null = null;
  if (rod && glass?.geometry) {
    const mesh = rod.o as THREE.Mesh;
    const { min, max } = bounds(mesh);
    rest.set((min.x + max.x) / 2, min.y, (min.z + max.z) / 2).add(rod.o.position);
    mouth.set(rest.x, bounds(glass).max.y + glass.position.y, rest.z);
    rise = mouth.y - rest.y + 0.15 * unit;
    // Serum drawn up inside the glass rod.
    const tall = (max.y - min.y) * 0.42;
    const thin = (max.x - min.x) * 0.24;
    filling = new THREE.Mesh(
      new THREE.CylinderGeometry(thin, thin * 0.6, tall, 16),
      new THREE.MeshStandardMaterial({ color: 0xf0c4a6, roughness: 0.15, emissive: 0x33201a }),
    );
    filling.position.set((min.x + max.x) / 2, min.y + tall / 2 + (max.y - min.y) * 0.02, (min.z + max.z) / 2);
    filling.visible = false;
    rod.o.add(filling);
  }
  point.copy(rest);
  // The bulb sits on the bottle's axis, so narrowing it presses it evenly.
  const bulb = root.name === "serum" ? root.getObjectByName("serum_pipette") : undefined;
  const lit = root.name === "serum" ? (root.getObjectByName("serum_liquid") as THREE.Mesh | undefined) : undefined;
  const wet = lit?.material as THREE.MeshStandardMaterial | undefined;
  const dark = wet?.emissive?.clone();
  const warm = new THREE.Color(0x5a3826);

  return {
    pivot,
    reflection,
    height,
    aspect: width,
    setGesture,
    lift: rise / unit,
    setAside(k: number) {
      if (!rod) return;
      // Straight up the bottle's own axis, so the rod never crosses the glass.
      // The gesture's small lift is already there and is absorbed into it.
      pipette.forEach((p) => {
        const raised = p.o.position.y - p.y;
        p.o.position.y = p.y + raised + (rise - raised) * k;
      });
      point.copy(rest);
      point.y += rod.o.position.y - rod.y;
      if (filling) filling.visible = k > 0.5;
    },
    press(squeeze: number, glow: number) {
      bulb?.scale.set(1 - squeeze * 0.16, 1, 1 - squeeze * 0.16);
      if (dark) wet!.emissive.copy(dark).lerp(warm, glow);
    },
    tip(target: THREE.Vector3) {
      root.updateWorldMatrix(true, false);
      return root.localToWorld(target.copy(point));
    },
    mouth(target: THREE.Vector3) {
      root.updateWorldMatrix(true, false);
      return root.localToWorld(target.copy(mouth));
    },
    setReflection(strength: number, floor: number) {
      reflection.visible = strength > 0.01;
      if (!reflection.visible) return;
      reflection.position.y = floor;
      image.position.set(pivot.position.x, pivot.position.y - floor, pivot.position.z);
      image.rotation.copy(pivot.rotation);
      image.scale.copy(pivot.scale);
      mirrorUniforms.uFloor.value = floor;
      mirrorUniforms.uFade.value = pivot.scale.y * 0.46;
      mirrorUniforms.uStrength.value = strength;
    },
    setOpacity(o: number) {
      pivot.visible = o > 0.01;
      materials.forEach(({ m, opacity, transparent }) => {
        m.opacity = opacity * o;
        m.transparent = transparent || o < 0.999;
      });
    },
  };
}

/** Downloads the package file ahead of time, without parsing or drawing it. */
export function prefetchProducts() {
  void fetch(modelsUrl).catch(() => {});
}

/** Starts loading at once; models fill in, in story order, when ready. */
export function createProducts(onError: () => void, anisotropy = 1) {
  const models: ProductModel[] = [];
  const draco = new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + "draco/");
  const loader = new GLTFLoader().setDRACOLoader(draco);
  let loaded: THREE.Object3D | null = null;

  const ready = loader
    .loadAsync(modelsUrl)
    .then((gltf) => {
      loaded = gltf.scene;
      const parts = ORDER.map(([name, height]) => {
        const root = gltf.scene.getObjectByName(name);
        if (!root) throw new Error("missing model " + name);
        return prepare(root, height, anisotropy);
      });
      models.push(...parts);
      draco.dispose();
    })
    .catch((error) => {
      console.warn("AURELLE products could not load", error);
      draco.dispose();
      onError();
    });

  return {
    models,
    ready,
    dispose() {
      const done = new Set<unknown>();
      const free = (o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry.dispose();
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && !done.has(m)) {
          done.add(m);
          m.map?.dispose();
          m.roughnessMap?.dispose();
          m.metalnessMap?.dispose();
          m.dispose();
        }
      };
      loaded?.traverse(free);
      models.forEach((model) => {
        model.pivot.traverse(free);
        model.reflection.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose());
      });
    },
  };
}
