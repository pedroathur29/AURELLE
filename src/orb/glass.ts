import * as THREE from "three";

/*
 * The materials of the two glass packages (cleansing gel and serum), one per
 * part of the real object, on the meshes of tools/blender/build_products.py.
 *
 * The page behind the canvas cannot be sampled by WebGL, so clear glass drawn
 * as a see-through shell looks like a decal. Instead each glass body draws
 * what stands behind it itself (the same grounds as the CSS), bent by the
 * lens a filled bottle is, tinted by the length of glass each ray crosses and
 * veiled by its frosting. Over that go, in order: the inner wall, what fills
 * the bottle, what stands inside it and the reflections on the outer surface.
 */

/** What stands behind the canvas, as the glass sees it. Set by the scene. */
export const behind = {
  /** The canvas in device pixels. */
  uRes: { value: new THREE.Vector2(1, 1) },
  /** The water line of the first scene, as a fraction from the top. */
  uHorizon: { value: 0.8 },
  /** 0..1: the dark bench passing in from the right. */
  uWipe: { value: 0 },
  /** 0..1: the cream passing in after it. */
  uWipe2: { value: 0 },
  /** 1 on the closing screen. */
  uClose: { value: 0 },
  /** 1: a checked card instead, for the model viewer. */
  uGrid: { value: 0 },
};

/** Each bottle's radius on screen, as a fraction of the width. */
export const radius = { gel: { value: 0.05 }, serum: { value: 0.05 } };
/** 0..1: the serum lights up as a drop lands in it. */
export const serumGlow = { value: 0 };

const VERTEX = /* glsl */ `
varying vec3 vNormalView;
varying vec3 vToEye;
varying vec3 vLocal;
varying float vUp;
void main() {
  vLocal = position;
  vUp = normal.y;
  vNormalView = normalize(normalMatrix * normal);
  #include <begin_vertex>
  #include <project_vertex>
  vToEye = -mvPosition.xyz;
}
`;

const HEAD = /* glsl */ `
uniform float uOpacity;
varying vec3 vNormalView;
varying vec3 vToEye;
varying vec3 vLocal;
varying float vUp;
float line(float v, float at, float width) { float d = (v - at) / width; return exp(-d * d); }
`;

/* The colours are mixed as the CSS mixes them, in sRGB, and written as such. */
const GROUND = /* glsl */ `
uniform vec2 uRes;
uniform float uHorizon;
uniform float uWipe;
uniform float uWipe2;
uniform float uClose;
uniform float uRadius;
uniform float uGrid;
vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
// How much of a pixel a ground passing in from the right has covered.
float passed(vec2 q, float u) {
  vec2 dir = vec2(0.9848, 0.1736);
  float len = abs(uRes.x * dir.x) + abs(uRes.y * dir.y);
  float t = 0.5 + dot((q - 0.5) * uRes, dir) / len;
  float edge = 1.16 - u * 1.32;
  return smoothstep(edge - 0.16, edge + 0.16, t);
}
// The serum's deep green bench and its polished top.
vec3 bench(vec2 q) {
  float t = length((q - vec2(0.44, 0.46)) / vec2(0.62, 0.78));
  vec3 col = t < 0.46
    ? mix(rgb(59.0, 96.0, 64.0), rgb(34.0, 57.0, 42.0), t / 0.46)
    : mix(rgb(34.0, 57.0, 42.0), rgb(16.0, 30.0, 21.0), clamp((t - 0.46) / 0.54, 0.0, 1.0));
  float top = smoothstep(0.872, 0.884, q.y);
  return mix(col, mix(rgb(86.0, 110.0, 88.0), rgb(12.0, 24.0, 16.0), clamp((q.y - 0.88) / 0.1, 0.0, 1.0)), top * 0.6);
}
vec3 ground(vec2 q, float soft) {
  if (uGrid > 0.5) {
    vec2 cell = floor(q * uRes / (uRes.y / 22.0));
    return mod(cell.x + cell.y, 2.0) < 1.0 ? rgb(238.0, 236.0, 228.0) : rgb(150.0, 168.0, 146.0);
  }
  if (uClose > 0.5) {
    return q.y < 0.5
      ? mix(rgb(243.0, 241.0, 232.0), rgb(235.0, 238.0, 226.0), clamp(q.y * 2.0, 0.0, 1.0))
      : mix(rgb(235.0, 238.0, 226.0), rgb(225.0, 236.0, 221.0), clamp(q.y * 2.0 - 1.0, 0.0, 1.0));
  }
  vec3 col = mix(rgb(238.0, 244.0, 234.0), rgb(213.0, 228.0, 208.0), clamp(q.y / 0.8, 0.0, 1.0));
  float d = clamp((q.y - uHorizon) / max(0.2, 2.1 - uHorizon), 0.0, 1.0);
  vec3 water = rgb(185.0, 207.0, 180.0);
  water = d < 0.26
    ? mix(water, vec3(1.0), 0.45 * (1.0 - d / 0.26))
    : mix(water, rgb(24.0, 48.0, 30.0), 0.66 * (d - 0.26) / 0.74);
  col = mix(col, water, smoothstep(uHorizon - soft, uHorizon + soft, q.y));
  if (uWipe > 0.0) col = mix(col, bench(q), passed(q, uWipe));
  if (uWipe2 > 0.0) col = mix(col, rgb(228.0, 231.0, 214.0), passed(q, uWipe2));
  return col;
}
`;

/* The glass body: the page seen through two walls and the gel between them. */
const BODY = /* glsl */ `
${HEAD}
${GROUND}
void main() {
  vec3 n = normalize(vNormalView);
  float facing = clamp(abs(dot(n, normalize(vToEye))), 0.0, 1.0);
  // 0 in the middle of the bottle, 1 at its outline.
  float b = sqrt(1.0 - facing * facing);
  float inner = 0.91;
  // The base is solid glass; above it there is a cavity.
  float solid = 1.0 - smoothstep(0.064, 0.074, vLocal.y);
  float cavity = (1.0 - solid) * sqrt(max(0.0, inner * inner - b * b));
  float wall = sqrt(max(0.0, 1.0 - b * b)) - cavity;
  float filled = (1.0 - smoothstep(0.662, 0.676, vLocal.y)) * (1.0 - solid);

  vec2 q = gl_FragCoord.xy / uRes;
  q.y = 1.0 - q.y;
  // Filled, the bottle is a strong lens and turns the background round.
  vec2 bend = vec2(n.x * uRadius * mix(0.45, -1.5, filled), -n.y * uRadius * 0.9);
  vec3 col = ground(clamp(q + bend, 0.0, 1.0), 0.008 + 0.012 * b);

  col *= exp(-wall * vec3(0.17, 0.2, 0.29));
  col *= mix(vec3(1.0), vec3(0.992, 0.973, 0.925), filled);
  // The light frosting.
  col = mix(col, vec3(0.95, 0.943, 0.925), 0.25 + 0.08 * line(vLocal.y, 0.69, 0.06));
  // Where the wall is seen edge-on it reads: a dim line, then the bright rim.
  col *= 1.0 - 0.2 * line(b, 0.945, 0.038) - 0.09 * line(b, inner, 0.014) * (1.0 - solid);
  col = mix(col, vec3(1.0, 0.99, 0.965), 0.42 * smoothstep(0.972, 0.999, b));
  // The window on the left, the shaded side on the right.
  col += 0.055 * line(n.x, -0.6, 0.17);
  col *= 1.0 - 0.085 * smoothstep(0.25, 0.85, n.x);
  // The heavy foot and the turn of the shoulder catch the light.
  col *= 1.0 - 0.05 * solid - 0.16 * line(vLocal.y, 0.067, 0.0045);
  col += 0.12 * line(vLocal.y, 0.015, 0.009) + 0.1 * line(vLocal.y, 0.707, 0.0065);
  col *= 1.0 - 0.14 * line(vLocal.y, 0.004, 0.0045);

  gl_FragColor = vec4(col, uOpacity);
  #include <dithering_fragment>
}
`;

/* The inside face of the wall and of the base. */
const INSIDE = /* glsl */ `
${HEAD}
void main() {
  float facing = clamp(abs(dot(normalize(vNormalView), normalize(vToEye))), 0.0, 1.0);
  float a = 0.36 * pow(1.0 - facing, 3.0);
  vec3 col = vec3(0.6, 0.555, 0.47);
  float floorEdge = line(vLocal.y, 0.083, 0.006);
  col = mix(col, vec3(1.0, 0.98, 0.93), floorEdge);
  gl_FragColor = vec4(col, (a + 0.09 * floorEdge) * uOpacity);
  #include <dithering_fragment>
}
`;

/* The gel: clear, faintly straw, with its surface under the shoulder. */
const GEL = /* glsl */ `
${HEAD}
void main() {
  float facing = clamp(abs(dot(normalize(vNormalView), normalize(vToEye))), 0.0, 1.0);
  float surface = smoothstep(0.75, 0.95, vUp) * step(0.6, vLocal.y);
  float meniscus = line(vLocal.y, 0.6715, 0.0038);
  vec3 col = vec3(0.89, 0.855, 0.755);
  float a = 0.04 + 0.055 * facing + 0.14 * pow(1.0 - facing, 2.0);
  col = mix(col, vec3(0.88, 0.83, 0.7), surface);
  a = mix(a, 0.2, surface);
  col = mix(col, vec3(1.0, 0.985, 0.94), meniscus);
  a += 0.42 * meniscus;
  gl_FragColor = vec4(col, a * uOpacity);
  #include <dithering_fragment>
}
`;

/* The back of the paper, seen through the glass when the bottle is turned. */
const PAPER_BACK = /* glsl */ `
${HEAD}
void main() {
  gl_FragColor = vec4(0.9, 0.885, 0.85, 0.82 * uOpacity);
  #include <dithering_fragment>
}
`;

/* The serum's body: satin glass, so the page behind arrives soft and milky. */
const SERUM_BODY = /* glsl */ `
${HEAD}
${GROUND}
void main() {
  vec3 n = normalize(vNormalView);
  float facing = clamp(abs(dot(n, normalize(vToEye))), 0.0, 1.0);
  float b = sqrt(1.0 - facing * facing);
  float inner = 0.918;
  float solid = 1.0 - smoothstep(0.052, 0.064, vLocal.y);
  float cavity = (1.0 - solid) * sqrt(max(0.0, inner * inner - b * b));
  float wall = sqrt(max(0.0, 1.0 - b * b)) - cavity;

  vec2 q = gl_FragCoord.xy / uRes;
  q.y = 1.0 - q.y;
  vec2 bend = vec2(n.x * uRadius * 0.35, -n.y * uRadius * 0.6);
  vec3 col = ground(clamp(q + bend, 0.0, 1.0), 0.04);

  col *= exp(-wall * vec3(0.1, 0.12, 0.17));
  col = mix(col, vec3(0.915, 0.895, 0.868), 0.46);
  col *= 1.0 - 0.13 * line(b, 0.94, 0.045);
  col = mix(col, vec3(0.99, 0.97, 0.94), 0.34 * smoothstep(0.965, 0.999, b));
  col += 0.11 * line(vLocal.y, 0.017, 0.013);
  col *= 1.0 - 0.11 * line(vLocal.y, 0.058, 0.007);

  gl_FragColor = vec4(col, uOpacity);
  #include <dithering_fragment>
}
`;

/* The serum itself: pale peach and all but opaque. */
const SERUM = /* glsl */ `
${HEAD}
uniform float uGlow;
void main() {
  vec3 n = normalize(vNormalView);
  float surface = smoothstep(0.75, 0.95, vUp) * step(0.45, vLocal.y);
  vec3 col = vec3(0.925, 0.755, 0.635);
  col *= 1.0 - 0.15 * smoothstep(0.15, 0.95, n.x) - 0.05 * smoothstep(0.55, 1.0, -n.x);
  col += 0.075 * line(n.x, -0.42, 0.22);
  col *= 1.0 - 0.07 * (1.0 - smoothstep(0.06, 0.2, vLocal.y));
  col = mix(col, vec3(0.94, 0.8, 0.69), surface);
  col = mix(col, vec3(0.98, 0.88, 0.8), 0.3 * line(vLocal.y, 0.539, 0.006));
  col += uGlow * vec3(0.15, 0.095, 0.05);
  // Towards its surface the frosting takes over, so the level reads softly.
  float a = 0.9 - 0.34 * smoothstep(0.47, 0.545, vLocal.y);
  gl_FragColor = vec4(col, a * uOpacity);
  #include <dithering_fragment>
}
`;

/* The frosting of the outer face, over everything inside. */
const VEIL = /* glsl */ `
${HEAD}
void main() {
  vec3 n = normalize(vNormalView);
  float facing = clamp(abs(dot(n, normalize(vToEye))), 0.0, 1.0);
  vec3 col = mix(vec3(0.96, 0.945, 0.918), vec3(0.72, 0.685, 0.64), 0.55 * smoothstep(0.3, 0.92, n.x));
  float a = 0.2 + 0.36 * pow(1.0 - facing, 1.6) + 0.1 * line(n.x, -0.55, 0.18);
  a += 0.1 * (1.0 - smoothstep(0.052, 0.066, vLocal.y)) + 0.14 * smoothstep(0.5, 0.57, vLocal.y);
  gl_FragColor = vec4(col, a * uOpacity);
  #include <dithering_fragment>
}
`;

/* Small clear glass (bulb, flange, rod): it reads by its edges and glints. */
const CLEAR = /* glsl */ `
${HEAD}
void main() {
  vec3 n = normalize(vNormalView);
  float facing = clamp(abs(dot(n, normalize(vToEye))), 0.0, 1.0);
  float b = sqrt(1.0 - facing * facing);
  float edge = line(b, 0.9, 0.065);
  float glint = line(n.x, -0.46, 0.085);
  vec3 col = mix(vec3(0.93, 0.945, 0.925), vec3(0.5, 0.5, 0.46), edge);
  col = mix(col, vec3(1.0), glint);
  float a = 0.09 + 0.5 * pow(1.0 - facing, 2.6) + 0.2 * edge + 0.34 * glint;
  // The thick foot of the flange gathers more light than the bulb.
  a += 0.14 * (1.0 - smoothstep(0.846, 0.852, vLocal.y)) * step(0.8, vLocal.y);
  gl_FragColor = vec4(col, a * uOpacity);
  #include <dithering_fragment>
}
`;

export type Layer =
  | "body" | "paperBack" | "inside" | "gel" | "pump" | "shine"
  | "serumBody" | "serum" | "rod" | "veil" | "serumShine" | "clear" | "clearShine"
  | "serumPaperBack" | "serumInside";

/* Drawn in this order, after the ground shadow and the opaque parts. */
const ORDER: Record<Layer, number> = {
  body: 2, paperBack: 3, inside: 4, gel: 5, pump: 6, shine: 7,
  serumBody: 2, serumPaperBack: 3, serumInside: 4, serum: 5, rod: 6, veil: 7, serumShine: 8, clear: 9, clearShine: 10,
};

function shader(fragmentShader: string, side: THREE.Side, own: Record<string, THREE.IUniform> = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    side,
    transparent: true,
    depthWrite: false,
  });
  material.uniforms = {
    ...behind,
    ...own,
    // Follows the material's own opacity, which the scene fades.
    uOpacity: {
      get value() {
        return material.opacity;
      },
    },
  };
  return material;
}

/* Black glass added over the rest leaves only what the surface reflects. */
function reflections(roughness: number, specularIntensity: number) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    roughness,
    ior: 1.5,
    specularIntensity,
    transparent: true,
    // Light is added; how much the canvas covers the page is left alone, or
    // the clear parts, with nothing drawn behind them, would turn black.
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
  });
}

export function glassMaterial(layer: Layer): THREE.Material {
  switch (layer) {
    case "body":
      return shader(BODY, THREE.FrontSide, { uRadius: radius.gel });
    case "inside":
    case "serumInside":
      return shader(INSIDE, THREE.DoubleSide);
    case "gel":
      return shader(GEL, THREE.FrontSide);
    case "paperBack":
    case "serumPaperBack":
      return shader(PAPER_BACK, THREE.BackSide);
    case "pump":
      return new THREE.MeshStandardMaterial({
        color: 0xf3efe5,
        roughness: 0.35,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      });
    // A photographer's discretion: soft bands, not the lamps themselves.
    case "shine":
      return reflections(0.3, 0.36);
    case "serumBody":
      return shader(SERUM_BODY, THREE.FrontSide, { uRadius: radius.serum });
    case "serum":
      return shader(SERUM, THREE.FrontSide, { uGlow: serumGlow });
    case "veil":
      return shader(VEIL, THREE.FrontSide);
    case "rod":
    case "clear":
      return shader(CLEAR, THREE.FrontSide);
    case "serumShine":
      return reflections(0.52, 0.3);
    case "clearShine":
      return reflections(0.08, 0.75);
  }
}

/* Per package: each mesh's own layer (none: it keeps the file's material)
   and the ones laid over the same geometry. */
const DRESS: Record<string, [mesh: string, own: Layer | null, over?: Layer[]][]> = {
  gel: [
    ["gel_glass", "body", ["shine"]],
    ["gel_glass_inner", "inside"],
    ["gel_liquid", "gel"],
    ["gel_pump", "pump"],
    ["gel_dip", "pump"],
    ["gel_label", null, ["paperBack"]],
  ],
  serum: [
    ["serum_glass", "serumBody", ["veil", "serumShine"]],
    ["serum_glass_inner", "serumInside"],
    ["serum_liquid", "serum"],
    ["serum_rod_inner", "rod"],
    ["serum_flange", "clear", ["clearShine"]],
    ["serum_pipette", "clear", ["clearShine"]],
    ["serum_label", null, ["serumPaperBack"]],
  ],
};

/** Gives a glass package's meshes their materials and adds the layers. */
export function dress(root: THREE.Object3D) {
  const wear = (mesh: THREE.Mesh, layer: Layer) => {
    mesh.material = glassMaterial(layer);
    mesh.renderOrder = ORDER[layer];
    mesh.userData.glass = layer;
  };
  for (const [name, own, over = []] of DRESS[root.name] ?? []) {
    const mesh = root.getObjectByName(name) as THREE.Mesh;
    // Children of the mesh, so they move and squeeze with it.
    for (const layer of over) {
      const copy = new THREE.Mesh(mesh.geometry);
      copy.name = `${name}_${layer}`;
      wear(copy, layer);
      mesh.add(copy);
    }
    if (own) wear(mesh, own);
  }
}
