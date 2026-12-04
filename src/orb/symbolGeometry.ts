import * as THREE from "three";

/** Outer reach of the band, used by the camera to frame it. */
export const SYMBOL_RADIUS = 2.05;

const PATH_RADIUS = 1.45;
const HALF_WIDTH = 0.55;
const CENTRE_THICKNESS = 0.016;
const RIM_RADIUS = 0.058;
const CUP = 0.11;

/**
 * Cross-section of the band, in (across, through) coordinates normalised to a
 * half-width of `w`: a thin cupped centre swelling into two rounded lips.
 */
function profile(w: number, sideSteps: number, capSteps: number): [number, number][] {
  const inner = w - RIM_RADIUS;
  const half = (s: number) => CENTRE_THICKNESS + (RIM_RADIUS - CENTRE_THICKNESS) * s ** 8;
  const cup = (s: number) => CUP * (1 - s * s);
  const points: [number, number][] = [];

  for (let i = 0; i < sideSteps; i++) {
    const s = -1 + (2 * i) / sideSteps;
    points.push([s * inner, half(s) + cup(s)]);
  }
  for (let i = 0; i < capSteps; i++) {
    const a = Math.PI / 2 - (Math.PI * i) / capSteps;
    points.push([inner + Math.cos(a) * RIM_RADIUS, Math.sin(a) * RIM_RADIUS]);
  }
  for (let i = 0; i < sideSteps; i++) {
    const s = 1 - (2 * i) / sideSteps;
    points.push([s * inner, -half(s) + cup(s)]);
  }
  for (let i = 0; i < capSteps; i++) {
    const a = -Math.PI / 2 - (Math.PI * i) / capSteps;
    points.push([-inner + Math.cos(a) * RIM_RADIUS, Math.sin(a) * RIM_RADIUS]);
  }
  return points;
}

/**
 * The AURELLE symbol: one closed ribbon that makes a single full twist on its
 * way round, so its two lips cross twice when seen from the front.
 */
export function buildSymbolGeometry(segments: number, detail: number): THREE.BufferGeometry {
  const sideSteps = detail;
  const capSteps = Math.max(5, Math.round(detail / 2));
  const ring = 2 * (sideSteps + capSteps);
  const positions: number[] = [];
  const edge: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const radial = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const axial = new THREE.Vector3(0, 0, 1);
    const radius = PATH_RADIUS * (1 + 0.03 * Math.sin(2 * a + 0.6));
    const centre = radial.clone().multiplyScalar(radius);
    centre.z = 0.07 * Math.sin(a + 1.1);

    const twist = a + 0.95;
    const across = radial.clone().multiplyScalar(Math.cos(twist)).addScaledVector(axial, Math.sin(twist));
    const through = radial.clone().multiplyScalar(-Math.sin(twist)).addScaledVector(axial, Math.cos(twist));
    // Broadest at the lower left, narrowing as it climbs away.
    const width = HALF_WIDTH * (0.84 + 0.16 * Math.cos(a - 3.9));

    for (const [x, y] of profile(width, sideSteps, capSteps)) {
      const p = centre.clone().addScaledVector(across, x).addScaledVector(through, y);
      positions.push(p.x, p.y, p.z);
      edge.push(Math.min(1, Math.abs(x) / width));
    }
  }

  // Indices wrap in both directions, so normals are smooth with no seam.
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    for (let j = 0; j < ring; j++) {
      const k = (j + 1) % ring;
      const a = i * ring + j;
      const b = next * ring + j;
      const c = next * ring + k;
      const d = i * ring + k;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
