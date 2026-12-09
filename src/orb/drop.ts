import * as THREE from "three";
import { smooth } from "../storyTimeline";

/*
 * The serum's scene. The scroll draws the pipette up out of the bottle; once it
 * is there the drops keep their own, unhurried time, however fast the page was
 * moved: the bulb is pressed, a drop gathers at the point, lets go and falls
 * back through the neck, and the liquid answers.
 */

/* One cycle, in seconds. */
const CYCLE = 3.8;
const SWELL: [number, number] = [0.15, 1.8];
const FALL: [number, number] = [1.8, 2.4];

const span = ([a, b]: [number, number], t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

export function createDrop() {
  const group = new THREE.Group();

  // A drop of radius 1 about its centre; its point is drawn out by `neck`.
  const geometry = new THREE.SphereGeometry(1, 40, 32);
  const round = geometry.attributes.position.array.slice() as Float32Array;
  let drawn = -1;
  const shape = (neck: number) => {
    if (Math.abs(neck - drawn) < 0.005) return;
    drawn = neck;
    const at = geometry.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const y = round[i * 3 + 1];
      const up = Math.max(0, y);
      const pinch = 1 - neck * Math.pow(up, 0.8) * 0.85;
      at.setXYZ(i, round[i * 3] * pinch, y + neck * Math.pow(up, 3) * 1.3, round[i * 3 + 2] * pinch);
    }
    at.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  // The serum itself: pale, wet and clear, lit by the same studio.
  const liquid = new THREE.MeshPhysicalMaterial({
    color: 0xf3cdb2,
    emissive: 0x3a2418,
    roughness: 0.02,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 3,
    transparent: true,
    opacity: 0.86,
  });
  const drop = new THREE.Mesh(geometry, liquid);
  drop.renderOrder = 4;
  group.add(drop);

  group.visible = false;

  return {
    group,
    hide() {
      group.visible = false;
    },
    /**
     * tip: the pipette's point; mouth: the bottle's opening; unit: the
     * package's height; time: seconds since the pipette arrived. Returns how
     * hard the bulb is pressed and how brightly the liquid answers, 0..1.
     */
    update(tip: THREE.Vector3, mouth: THREE.Vector3, unit: number, time: number) {
      const t = time % CYCLE;
      const swell = span(SWELL, t);
      const fall = span(FALL, t);
      const answer = {
        press: smooth(0, 1.6, t) * (1 - smooth(2, 2.9, t)),
        glow: Math.sin(Math.PI * span([2.35, 3.7], t)),
      };
      group.visible = swell > 0 && fall < 1;
      if (!group.visible) return answer;

      // Hanging, it grows and its neck draws out; free, it rounds up, falls
      // faster and faster and slips into the bottle.
      const radius = unit * 0.04 * (0.35 + 0.65 * smooth(0, 1, swell));
      shape(fall > 0 ? 0.25 * (1 - smooth(0, 0.35, fall)) : 0.35 + 0.65 * swell);
      const stretch = 1 + smooth(0.2, 1, fall) * 0.35;
      drop.scale.set(radius / Math.sqrt(stretch), radius * stretch, radius / Math.sqrt(stretch));
      const hung = tip.y - radius * (1 + 1.1 * swell);
      const k = fall * fall;
      drop.position.set(
        THREE.MathUtils.lerp(tip.x, mouth.x, k),
        THREE.MathUtils.lerp(hung, mouth.y - radius * 1.5, k),
        THREE.MathUtils.lerp(tip.z, mouth.z, k),
      );
      return answer;
    },
    dispose() {
      geometry.dispose();
      liquid.dispose();
    },
  };
}
