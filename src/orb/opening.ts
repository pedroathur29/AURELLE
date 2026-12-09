import * as THREE from "three";

/*
 * The symbol's opening as it appears on screen, so that a scene can stand
 * behind it: for each step round the band, the point of its cross-section
 * nearest the ring's centre. The same outline clips the ground (a CSS polygon)
 * and masks the packages (a sheet written to the depth buffer round the hole),
 * so both are revealed by exactly the ribbon the reader sees.
 */
export interface Opening {
  /** Clip path for the scene's ground, in stage pixels. */
  clip: string;
  /** Nothing of the ribbon is left on screen: the scene is the screen. */
  covered: boolean;
  /** Distance from the centre to the nearest edge, in pixels. */
  radius: number;
}

const STEPS = 90;
const SECTION = 18;
/** Behind this the camera would turn the point inside out. */
const NEAR = -0.06;

export function createOpening(geometry: THREE.BufferGeometry, segments: number) {
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const across = position.count / segments;
  const stride = Math.max(1, Math.floor(across / SECTION));
  // Direction and distance of each point of the outline from the centre.
  const dx = new Float32Array(STEPS);
  const dy = new Float32Array(STEPS);
  const reach = new Float32Array(STEPS);
  const px = new Float32Array(STEPS);
  const py = new Float32Array(STEPS);

  // The sheet round the hole: an inner and an outer loop joined by a strip.
  const sheet = new Float32Array(STEPS * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i < STEPS; i++) {
    const j = (i + 1) % STEPS;
    index.push(i, STEPS + i, j, j, STEPS + i, STEPS + j);
  }
  const sheetGeometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(sheet, 3).setUsage(THREE.DynamicDrawUsage);
  sheetGeometry.setAttribute("position", attribute);
  sheetGeometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    vertexShader: "void main() { gl_Position = vec4(position.xy, -0.999, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    colorWrite: false,
    depthFunc: THREE.AlwaysDepth,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(sheetGeometry, material);
  mesh.frustumCulled = false;
  const mask = new THREE.Scene();
  mask.add(mesh);

  const point = new THREE.Vector3();

  /** Reads the outline of `ring` through `camera`. */
  function read(ring: THREE.Object3D, camera: THREE.Camera, width: number, height: number): Opening {
    ring.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const project = () => {
      point.applyMatrix4(camera.matrixWorldInverse);
      if (point.z > NEAR) point.z = NEAR;
      point.applyMatrix4(camera.projectionMatrix);
      point.set(((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height, 0);
    };
    point.setFromMatrixPosition(ring.matrixWorld);
    project();
    const cx = point.x;
    const cy = point.y;

    let radius = Infinity;
    for (let i = 0; i < STEPS; i++) {
      const at = Math.floor((i * segments) / STEPS) * across;
      let best = Infinity;
      for (let j = 0; j < across; j += stride) {
        point.fromBufferAttribute(position, at + j).applyMatrix4(ring.matrixWorld);
        project();
        const x = point.x - cx;
        const y = point.y - cy;
        const d = x * x + y * y;
        if (d < best) {
          best = d;
          dx[i] = x;
          dy[i] = y;
        }
      }
      const length = Math.sqrt(best) || 1;
      dx[i] /= length;
      dy[i] /= length;
      reach[i] = length;
      radius = Math.min(radius, length);
    }

    const far = (width + height) * 6;
    let clip = "";
    for (let i = 0; i < STEPS; i++) {
      // A hair past the ribbon's edge, so no seam shows under it.
      const r = reach[i] * 1.012;
      px[i] = cx + dx[i] * r;
      py[i] = cy + dy[i] * r;
      clip += `${i ? "," : ""}${px[i].toFixed(1)}px ${py[i].toFixed(1)}px`;
      const out = Math.max(far, r);
      sheet[i * 3] = (px[i] / width) * 2 - 1;
      sheet[i * 3 + 1] = 1 - (py[i] / height) * 2;
      sheet[(STEPS + i) * 3] = ((cx + dx[i] * out) / width) * 2 - 1;
      sheet[(STEPS + i) * 3 + 1] = 1 - ((cy + dy[i] * out) / height) * 2;
    }
    attribute.needsUpdate = true;

    const inside = (x: number, y: number) => {
      let odd = false;
      for (let i = 0, j = STEPS - 1; i < STEPS; j = i++) {
        if (py[i] > y !== py[j] > y && x < ((px[j] - px[i]) * (y - py[i])) / (py[j] - py[i]) + px[i]) odd = !odd;
      }
      return odd;
    };
    const covered = inside(0, 0) && inside(width, 0) && inside(0, height) && inside(width, height);
    return { clip: `polygon(${clip})`, covered, radius };
  }

  return {
    mask,
    read,
    dispose() {
      sheetGeometry.dispose();
      material.dispose();
    },
  };
}
