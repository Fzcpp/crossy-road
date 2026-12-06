import * as THREE from 'three';
import { instantiate, CharacterTemplates } from './models';
import { box, mergeParts } from './visuals';

export interface Stage {
  group: THREE.Group;
  holder: THREE.Group;
  coins: THREE.Group;
  charId: string;
}

/** The rotating menu diorama. */
export function createStage(scene: THREE.Scene, coinTemplate: THREE.Object3D): Stage {
  const group = new THREE.Group();
  group.visible = false;

  const parts: THREE.BufferGeometry[] = [];
  parts.push(box(7.6, 0.62, 5.3, 0, -0.31, 0, 0x77c54d));
  parts.push(box(7.34, 0.26, 5.06, 0, -0.74, 0, 0x7a5a35));
  for (let x = -3.4; x <= 3.4; x += 0.85) {
    for (let z = -2.3; z <= 2.3; z += 0.77) {
      const color = ((Math.round(x * 10) + Math.round(z * 10)) % 2 === 0) ? 0x7fcf55 : 0x74c14b;
      parts.push(box(0.82, 0.025, 0.74, x, 0.012, z, color));
    }
  }

  for (const [tx, tz, scale] of [[-2.8, -1.55, 1.15], [2.75, -1.5, 0.9]] as const) {
    parts.push(box(0.20 * scale, 0.52 * scale, 0.20 * scale, tx, 0.26 * scale, tz, 0x8a5a33));
    parts.push(box(0.74 * scale, 0.46 * scale, 0.74 * scale, tx, 0.70 * scale, tz, 0x45a23d));
    parts.push(box(0.50 * scale, 0.34 * scale, 0.50 * scale, tx, 1.03 * scale, tz, 0x52b048));
    parts.push(box(0.24 * scale, 0.16 * scale, 0.24 * scale, tx, 1.23 * scale, tz, 0x5bbd50));
  }
  for (const [bx, bz] of [[2.1, 1.4], [-2.3, 1.2], [2.5, -2.1]] as const) {
    parts.push(box(0.32, 0.24, 0.30, bx, 0.12, bz, 0x3d9b38));
    parts.push(box(0.24, 0.20, 0.24, bx + 0.12, 0.14, bz + 0.04, 0x4caf46));
  }
  for (const [fx, fz] of [[-1.4, 1.9], [0.6, 2.1], [1.7, 1.7], [-0.2, -2.05]] as const) {
    parts.push(box(0.04, 0.22, 0.04, fx, 0.11, fz, 0x3d7d2f));
    parts.push(box(0.12, 0.09, 0.12, fx, 0.26, fz, 0xffd34a));
  }

  for (let x = -3.4; x <= 3.4; x += 0.85) {
    parts.push(box(0.10, 0.62, 0.08, x, 0.31, -2.52, 0xf7f1dd));
    parts.push(box(0.10, 0.14, 0.08, x, 0.70, -2.52, 0xf7f1dd));
  }
  parts.push(box(6.95, 0.09, 0.06, 0, 0.42, -2.52, 0xf7f1dd));

  const staticMesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.90,
    metalness: 0,
    flatShading: true,
  }));
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  group.add(staticMesh);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.28, 0.20, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2d4a8, roughness: 0.72, metalness: 0.02, flatShading: true }),
  );
  pedestal.position.y = 0.10;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  const holder = new THREE.Group();
  holder.position.y = 0.20;
  group.add(holder);

  const coins = new THREE.Group();
  const coinSpots = [[-2.25, 1.45, -0.9], [2.3, 1.30, 0.15], [0.2, 1.55, -1.75]] as const;
  for (let i = 0; i < coinSpots.length; i++) {
    const mesh = coinTemplate.clone(true);
    mesh.scale.setScalar(0.82);
    mesh.position.set(coinSpots[i][0], coinSpots[i][1], coinSpots[i][2]);
    coins.add(mesh);
  }
  group.add(coins);

  scene.add(group);
  return { group, holder, coins, charId: '' };
}

export function setStageCharacter(stage: Stage, templates: CharacterTemplates, id: string): void {
  const template = templates[id];
  if (!template) return;
  stage.holder.clear();
  const model = instantiate(template);
  model.scale.setScalar(1.7);
  stage.holder.add(model);
  stage.charId = id;
}
