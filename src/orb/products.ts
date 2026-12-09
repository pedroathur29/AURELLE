import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import modelsUrl from "../assets/products/aurelle-products.glb?url";
import { dress, glassMaterial, serumGlow, type Layer } from "./glass";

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
 * The jar's satin glass over cream, without a transmission pass: its two
 * pieces are shaded by height and by how edge-on they are seen. The cream ends
 * in a soft rounded line above the thick foot and short of the outline (the
 * wall), the shoulder rolls over under the lid's shade, and one tall window
 * lights the left side. (The two bottles have their own materials, in glass.ts.)
 */
function jarShading(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vJarY;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvJarY = position.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying float vJarY;
float jarLine(float v, float at, float width) { float d = (v - at) / width; return exp(-d * d); }
void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 jarN = normalize(vNormal);
        float jarB = clamp(abs(jarN.x), 0.0, 1.0);
        // 1 below the cream, where there is only glass.
        float cream = 0.128 + 0.07 * pow(jarB, 6.0);
        float foot = 1.0 - smoothstep(cream - 0.022, cream + 0.03, vJarY);
        float wall = smoothstep(0.88, 0.955, jarB);
        // The printed name keeps the photographed taupe, not a near black.
        diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.215, 0.145, 0.092));
        diffuseColor.rgb *= vec3(0.99, 1.0, 1.035);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.7, 0.66), max(foot, wall * 0.7));
        diffuseColor.rgb *= 1.0 - 0.17 * jarLine(vJarY, cream, 0.017);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.83, 0.775, 0.69), smoothstep(0.1, 0.92, jarN.x));
        diffuseColor.rgb *= 1.0 - 0.17 * jarLine(vJarY, 0.628, 0.022);
        diffuseColor.rgb *= 1.0 - 0.12 * jarLine(vJarY, 0.004, 0.012);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float jarWindow = jarLine(jarN.x, -0.55, 0.2) * (1.0 - 0.5 * foot);
        outgoingLight += vec3(0.12, 0.116, 0.105) * jarWindow;
        outgoingLight += vec3(0.14, 0.13, 0.11) * jarLine(vJarY, 0.665, 0.008);
        outgoingLight += vec3(0.11, 0.1, 0.082) * jarLine(vJarY, 0.05, 0.02);
        outgoingLight += vec3(0.16, 0.148, 0.125) * smoothstep(0.972, 0.999, jarB);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "aurelle-jar";
}

/* The lid's broad light on the left and brown fall-off, as photographed. */
function lidShading(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float lidX = normalize(vNormal).x;
      float lidLight = exp(-pow((lidX + 0.45) / 0.24, 2.0));
      float lidShade = exp(-pow((lidX - 0.5) / 0.28, 2.0));
      diffuseColor.rgb *= 1.0 + 0.16 * lidLight - lidShade * vec3(0.22, 0.27, 0.34);`,
    );
    // The grain belongs to the side: on the top it would draw rings.
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vLidUp;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLidUp = normal.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying float vLidUp;\nvoid main() {")
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, smoothstep(0.5, 0.85, vLidUp));",
      );
  };
  material.customProgramCacheKey = () => "aurelle-lid";
}

/* The tube's pearly plastic: soft light on both edges, a quiet shade on the right. */
function tubeShading(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "float tubeLine(float v, float at, float width) { float d = (v - at) / width; return exp(-d * d); }\nvoid main() {",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // The printed name keeps the photographed taupe, not a near black.
        diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.2, 0.14, 0.1));
        float tubeX = normalize(vNormal).x;
        diffuseColor.rgb *= vec3(0.985, 0.99, 1.03);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.82, 0.76), smoothstep(0.2, 0.95, tubeX));`,
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight += vec3(0.1, 0.095, 0.085) * tubeLine(tubeX, -0.5, 0.2);
        outgoingLight += vec3(0.07, 0.065, 0.055) * tubeLine(tubeX, 0.72, 0.12);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "aurelle-tube";
}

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

const isJar = (name: string) => /^hidratante_(glass|foot)$/.test(name);
const isSatin = (name: string) => name === "gold_brushed" || name === "gold";

/*
 * A copy of a material for the mirror image: the same look, fading out with
 * the distance below the surface.
 */
function mirrored(source: THREE.Material, uniforms: Record<string, THREE.IUniform>, layer?: Layer) {
  // The bottles' layers are built anew: a clone would lose what they share.
  const m = (layer ? glassMaterial(layer) : source.clone()) as THREE.MeshStandardMaterial;
  if (!layer && isJar(m.name)) jarShading(m);
  if (!layer && isSatin(m.name)) lidShading(m);
  if (!layer && m.name === "protetor_tube") tubeShading(m);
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

  dress(root);

  const materials: { m: THREE.Material; opacity: number; transparent: boolean }[] = [];
  pivot.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
    if (mesh.userData.glass) {
      const own = mesh.material as THREE.Material;
      materials.push({ m: own, opacity: own.opacity, transparent: true });
      return;
    }
    // Materials such as the gold are shared in the file; each product fades
    // on its own, so it gets its own copies.
    const m = (mesh.material as THREE.Material).clone();
    mesh.material = m;
    // Labels are read at an angle as the products turn: keep them crisp.
    const map = (m as THREE.MeshStandardMaterial).map;
    if (map) map.anisotropy = Math.min(8, anisotropy);
    if (isJar(m.name)) jarShading(m);
    if (m.name === "gold_brushed") {
      // Brushed satin: the grain stays, its streaks and mirror edges go.
      const metal = m as THREE.MeshStandardMaterial;
      metal.roughness = 1.55;
      metal.metalness = 0.86;
      lidShading(m);
    }
    if (m.name === "gold") {
      // The sunscreen's cap: the same satin, smooth.
      const metal = m as THREE.MeshStandardMaterial;
      metal.roughness = 0.5;
      metal.metalness = 0.88;
      lidShading(m);
    }
    if (m.name === "protetor_tube") tubeShading(m);
    if (m.name === "serum_paper") {
      // The taupe paper keeps its grey under the bench's low side light, and
      // stays legible on its shaded side: part of its colour is its own.
      const paper = m as THREE.MeshStandardMaterial;
      paper.color.setRGB(0.76, 0.79, 0.82);
      paper.emissive.setRGB(0.15, 0.15, 0.155);
      paper.emissiveMap = paper.map;
    }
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
    mesh.material = mirrored(mesh.material as THREE.Material, mirrorUniforms, mesh.userData.glass);
    // Still before everything else, its own layers still in order.
    mesh.renderOrder = -10 + mesh.renderOrder * 0.5;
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
      const parts = moving(["serum_pipette", "serum_rod_inner", "serum_collar", "serum_flange"]);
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
  const pipette = root.name === "serum" ? moving(["serum_pipette", "serum_rod_inner", "serum_collar", "serum_flange"]) : [];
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
  // room under the point for a drop to fall. Drawn out, the glass tube is seen
  // shorter and stouter than it is inside the bottle, so that cap, tube and
  // bottle read as one dropper and not as parts come loose.
  let rise = 0;
  const SHORT = 0.3;
  const STOUT = 1.5;
  const tube = { x: 0, z: 0, length: 0, top: 0 };
  let filling: THREE.Mesh | null = null;
  if (rod && glass?.geometry) {
    const mesh = rod.o as THREE.Mesh;
    const { min, max } = bounds(mesh);
    rest.set((min.x + max.x) / 2, min.y, (min.z + max.z) / 2).add(rod.o.position);
    mouth.set(rest.x, bounds(glass).max.y + glass.position.y, rest.z);
    tube.x = (min.x + max.x) / 2;
    tube.z = (min.z + max.z) / 2;
    tube.length = max.y - min.y;
    tube.top = max.y;
    rise = mouth.y - rest.y - tube.length * SHORT + 0.1 * unit;
    // Serum drawn up inside the glass rod.
    const tall = (max.y - min.y) * 0.72;
    const thin = (max.x - min.x) * 0.36;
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
      // The tube thickens and shortens from its tip while it is still inside.
      const wide = 1 + (STOUT - 1) * k;
      const high = 1 - SHORT * k;
      const up = tube.top * (1 - high);
      rod.o.scale.set(wide, high, wide);
      rod.o.position.x = rod.x + tube.x * (1 - wide);
      rod.o.position.z = rod.z + tube.z * (1 - wide);
      point.copy(rest);
      point.y += rod.o.position.y - rod.y + tube.length * SHORT * k;
      rod.o.position.y += up;
      if (filling) filling.visible = k > 0.2;
    },
    press(squeeze: number, glow: number) {
      bulb?.scale.set(1 - squeeze * 0.16, 1, 1 - squeeze * 0.16);
      if (root.name === "serum") serumGlow.value = glow;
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
