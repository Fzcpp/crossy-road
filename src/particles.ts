import * as THREE from 'three';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  size: number;
  spin: number;
  color: THREE.Color;
}

export interface EmitOptions {
  count?: number;
  colors?: number[];
  speed?: number;
  up?: number;
  gravity?: number;
  life?: number;
  size?: number;
  spreadZ?: number;
}

interface SpawnOptions {
  gravity: number;
  drag: number;
  life: number;
  size: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 260;

/** One instanced draw call for dust, splashes, sparkles, feathers and confetti. */
export class Particles {
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly slots: Array<Particle | null>;
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.slots = new Array(MAX_PARTICLES).fill(null);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    options: SpawnOptions,
  ): void {
    let slot = -1;
    for (let tries = 0; tries < MAX_PARTICLES; tries++) {
      const candidate = (this.cursor + tries) % MAX_PARTICLES;
      if (this.slots[candidate] === null) {
        slot = candidate;
        this.cursor = (candidate + 1) % MAX_PARTICLES;
        break;
      }
    }
    if (slot === -1) {
      slot = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    }
    this.slots[slot] = {
      x, y, z, vx, vy, vz,
      gravity: options.gravity,
      drag: options.drag,
      life: options.life,
      maxLife: options.life,
      size: options.size,
      spin: (Math.random() - 0.5) * 9,
      color: options.color,
    };
  }

  emit(x: number, y: number, z: number, options: EmitOptions = {}): void {
    const count = options.count ?? 8;
    const colors = options.colors ?? [0xffd447];
    const speed = options.speed ?? 1.6;
    const up = options.up ?? 1.4;
    const spreadZ = options.spreadZ ?? 0.25;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * speed;
      const color = new THREE.Color(colors[Math.floor(Math.random() * colors.length)]);
      this.spawn(
        x + (Math.random() - 0.5) * 0.45,
        y + Math.random() * 0.22,
        z + (Math.random() - 0.5) * spreadZ,
        Math.cos(angle) * radius,
        up + Math.random() * up * 0.6,
        Math.sin(angle) * radius * 0.65,
        {
          gravity: options.gravity ?? 5,
          drag: 0.72,
          life: options.life ?? 0.55 + Math.random() * 0.3,
          size: options.size ?? 0.08,
          color,
        },
      );
    }
  }

  dust(x: number, y: number, z: number, count = 7, colors = [0xd9c69a, 0xc1ab7c, 0xf2e7c7]): void {
    this.emit(x, y + 0.02, z, { count, colors, speed: 1.3, up: 0.8, gravity: 4.5, life: 0.42, size: 0.07 });
  }

  splash(x: number, y: number, z: number): void {
    this.emit(x, y + 0.08, z, { count: 14, colors: [0x6fd4ff, 0xb9efff, 0x3b9fd0], speed: 2.0, up: 2.2, gravity: 8, life: 0.7, size: 0.075 });
  }

  sparkle(x: number, y: number, z: number, count = 8): void {
    this.emit(x, y + 0.25, z, { count, colors: [0xffe66d, 0xffd447, 0xfff4b8], speed: 1.3, up: 1.4, gravity: 1.2, life: 0.55, size: 0.065 });
  }

  feathers(x: number, y: number, z: number): void {
    this.emit(x, y + 0.35, z, { count: 12, colors: [0xf1ead8, 0x8d6a48, 0x5b4028, 0xffffff], speed: 1.5, up: 1.6, gravity: 1.1, life: 1.1, size: 0.09 });
  }

  confetti(x: number, y: number, z: number, count = 30): void {
    this.emit(x, y + 0.8, z, {
      count,
      colors: [0xffd447, 0xff6d6d, 0x66c843, 0x52b7ea, 0xb28cff, 0xff8fd0],
      speed: 2.5,
      up: 3.0,
      gravity: 5.2,
      life: 1.1,
      size: 0.07,
    });
  }

  steam(x: number, y: number, z: number): void {
    this.emit(x, y, z, { count: 4, colors: [0xdadde2, 0xf2f2f2, 0xb8bcc4], speed: 0.5, up: 0.9, gravity: -0.8, life: 0.9, size: 0.11 });
  }

  update(dt: number): void {
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const particle = this.slots[i];
      if (!particle) continue;
      any = true;
      particle.life -= dt;
      if (particle.life <= 0) {
        this.slots[i] = null;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const friction = Math.pow(particle.drag, dt * 60);
      particle.vx *= friction;
      particle.vz *= friction;
      particle.vy -= particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (particle.y < 0.02) {
        particle.y = 0.02;
        particle.vy *= -0.24;
        particle.vx *= 0.7;
        particle.vz *= 0.7;
      }
      const ratio = particle.life / particle.maxLife;
      this.dummy.position.set(particle.x, particle.y, particle.z);
      this.dummy.rotation.set(particle.spin * (1 - ratio), particle.spin * 2 * (1 - ratio), 0);
      this.dummy.scale.setScalar(particle.size * (0.35 + ratio * 0.85));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, particle.color);
    }
    this.mesh.visible = any;
    if (any) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots[i] = null;
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
}
