import * as THREE from "three";
import { breathe } from "../idle";

/*
 * A packshot studio for the product reflections: a dim room in warm daylight tones with a
 * tall softbox at the key side, a narrow strip behind the other shoulder and
 * a soft overhead panel. Cylinders pick these up as the long vertical
 * highlights of a product photograph; prefiltered once with PMREM.
 */
export async function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const disposables: { dispose(): void }[] = [];

  const roomGeometry = new THREE.BoxGeometry(20, 12, 20);
  const roomMaterial = new THREE.MeshBasicMaterial({ color: 0x8d877f, side: THREE.BackSide });
  scene.add(new THREE.Mesh(roomGeometry, roomMaterial));
  disposables.push(roomGeometry, roomMaterial);

  const panel = (w: number, h: number, intensity: number, color: number, pos: [number, number, number], look: [number, number, number]) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(intensity);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...pos);
    mesh.lookAt(...look);
    scene.add(mesh);
    disposables.push(geometry, material);
  };
  panel(20, 20, 1.1, 0xe4dcd1, [0, -5.9, 0], [0, 0, 0]); // floor bounce
  panel(2.6, 9, 6.6, 0xfff8f0, [-7, 0.5, 4.5], [0, 0, 0]); // key softbox
  panel(0.8, 9, 5.2, 0xffffff, [7.5, 0.8, -2.5], [0, 0, 0]); // rim strip
  panel(8, 4, 3.2, 0xfffaf5, [0, 5.9, 1.5], [0, 0, 0]); // overhead
  panel(5, 6, 1.4, 0xf7f1ea, [3.5, 0, 9.5], [0, 0, 0]); // fill card in front
  panel(6, 3, 2.4, 0xfffaf2, [-1, 4.2, -6], [0, 0, 0]); // behind and above: what flat lids reflect
  panel(0.5, 7, 3.6, 0xfff6ea, [-3.2, 0.4, 8], [0, 0, 0]); // a thin line of light down the front

  await breathe();
  // The room's shaders first, off the main thread; then the prefilter.
  await renderer.compileAsync(scene, new THREE.PerspectiveCamera());
  await breathe();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  disposables.forEach((d) => d.dispose());
  return texture;
}
