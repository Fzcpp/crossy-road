import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CHARACTERS } from './config';

export type CharacterTemplates = Record<string, THREE.Object3D>;

const MODEL_ROOT = 'assets/models/generated/';

export async function loadCharacters(): Promise<CharacterTemplates> {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    CHARACTERS.map(async (character) => {
      const gltf = await loader.loadAsync(`${MODEL_ROOT}char_${character.id}.glb`);
      const root = gltf.scene;
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = false;
          mesh.receiveShadow = false;
        }
      });
      return [character.id, root] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export async function loadProp(name: string): Promise<THREE.Object3D> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(`${MODEL_ROOT}${name}.glb`);
  return gltf.scene;
}

export function instantiate(template: THREE.Object3D): THREE.Object3D {
  const clone = template.clone(true);
  clone.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });
  return clone;
}

/** Render each character to a small transparent PNG so the shop can show real models. */
export function buildCharacterThumbnails(
  renderer: THREE.WebGLRenderer,
  templates: CharacterTemplates,
): Record<string, string> {
  const size = 192;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a6a, 1.35));
  const key = new THREE.DirectionalLight(0xfff8e8, 2.3);
  key.position.set(-3, 5, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fd4ff, 0.7);
  fill.position.set(4, 2, -3);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  camera.position.set(2.1, 1.55, 2.9);
  camera.lookAt(0, 0.56, 0);

  const target = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const pixels = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const previousTarget = renderer.getRenderTarget();
  const previousAlpha = renderer.getClearAlpha();

  renderer.setClearAlpha(0);
  const thumbs: Record<string, string> = {};

  for (const character of CHARACTERS) {
    const template = templates[character.id];
    if (!template) continue;
    const model = instantiate(template);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= bounds.min.y;

    const holder = new THREE.Group();
    holder.add(model);
    scene.add(holder);

    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);

    for (let y = 0; y < size; y++) {
      const source = (size - 1 - y) * size * 4;
      const dest = y * size * 4;
      for (let x = 0; x < size * 4; x++) image.data[dest + x] = pixels[source + x];
    }
    ctx.putImageData(image, 0, 0);
    thumbs[character.id] = canvas.toDataURL('image/png');
    scene.remove(holder);
  }

  renderer.setRenderTarget(previousTarget);
  renderer.setClearAlpha(previousAlpha);
  target.dispose();
  return thumbs;
}
