import * as THREE from "three";

class ParametricRingCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly fn: (t: number) => THREE.Vector3) {
    super();
  }
  override getPoint(t: number): THREE.Vector3 {
    return this.fn(t);
  }
}

export interface RibbonOptions {
  /** Base radius of the ring path. */
  radius: number;
  /** Segments along the closed path. */
  pathSegments: number;
  /** Segments around the ribbon's cross-section. */
  radialSegments: number;
  /** Half-width of the ribbon cross-section (tangential). */
  width: number;
  /** Half-thickness of the ribbon cross-section (perpendicular). */
  thickness: number;
  /** Euler tilt applied to the whole path, in radians. */
  tilt: THREE.Euler;
  /** Organic radius wobble amplitude (fraction of radius). */
  wobbleAmp?: number;
  wobbleFreq?: number;
  wobblePhase?: number;
  /** Out-of-plane wave amplitude (fraction of radius). */
  waveAmp?: number;
  waveFreq?: number;
  wavePhase?: number;
  /** Width taper: multiplier range along the path, e.g. [0.65, 1]. */
  widthTaper?: [number, number];
  taperFreq?: number;
}

/**
 * Builds a closed, organically-warped ribbon mesh by sweeping an elliptical
 * cross-section along a sculpted circular path using Frenet frames. Produces
 * a flowing glass-ribbon look rather than a uniform torus tube.
 */
export function buildRibbonGeometry(opts: RibbonOptions): THREE.BufferGeometry {
  const {
    radius,
    pathSegments,
    radialSegments,
    width,
    thickness,
    tilt,
    wobbleAmp = 0.05,
    wobbleFreq = 3,
    wobblePhase = 0,
    waveAmp = 0.12,
    waveFreq = 2,
    wavePhase = 0,
    widthTaper = [1, 1],
    taperFreq = 1,
  } = opts;

  const tiltMatrix = new THREE.Matrix4().makeRotationFromEuler(tilt);

  const pathPoint = (t: number): THREE.Vector3 => {
    const a = t * Math.PI * 2;
    const r = radius * (1 + wobbleAmp * Math.sin(a * wobbleFreq + wobblePhase));
    const z = radius * waveAmp * Math.sin(a * waveFreq + wavePhase);
    const v = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    return v.applyMatrix4(tiltMatrix);
  };

  const curve = new ParametricRingCurve(pathPoint);

  const frames = curve.computeFrenetFrames(pathSegments, true);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const [taperMin, taperMax] = widthTaper;

  for (let i = 0; i <= pathSegments; i++) {
    const t = i / pathSegments;
    const center = curve.getPoint(t);
    const normal = frames.normals[i % pathSegments];
    const binormal = frames.binormals[i % pathSegments];
    const taper =
      taperMin +
      (taperMax - taperMin) * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * taperFreq));

    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      const offset = new THREE.Vector3()
        .addScaledVector(normal, cosA * width * taper)
        .addScaledVector(binormal, sinA * thickness);

      const point = center.clone().add(offset);
      positions.push(point.x, point.y, point.z);

      const n = offset.clone().normalize();
      normals.push(n.x, n.y, n.z);

      uvs.push(t * 4, j / radialSegments);
    }
  }

  const ringVerts = radialSegments + 1;
  for (let i = 0; i < pathSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringVerts + j;
      const b = (i + 1) * ringVerts + j;
      const c = (i + 1) * ringVerts + j + 1;
      const d = i * ringVerts + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  return geometry;
}
