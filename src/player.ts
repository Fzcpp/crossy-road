import * as THREE from 'three';
import { COLS, HOP_DURATION, HOP_HEIGHT } from './config';
import { instantiate } from './models';
import { makeShadow } from './visuals';
import type { LogObject, Support, World } from './world';

export type DeathCause = 'car' | 'train' | 'water' | 'eagle';
export type MoveResult = 'moved' | 'blocked' | 'ignored';

export interface PlayerEvent {
  type: 'jump' | 'land';
  x: number;
  y: number;
  z: number;
}

interface Hop {
  fromX: number;
  fromZ: number;
  fromY: number;
  toX: number;
  toZ: number;
  toY: number;
  targetRow: number;
  targetCol: number;
  elapsed: number;
}

const TAU = Math.PI * 2;

export class Player {
  readonly root = new THREE.Group();
  readonly modelPivot = new THREE.Group();
  readonly shadow: THREE.Mesh;

  row = 0;
  col = 0;
  x = 0;
  y = 0;
  facing = 0;
  dead = false;
  deathCause: DeathCause | null = null;
  deathTime = 0;
  supportLog: LogObject | null = null;
  reducedMotion = false;

  private hop: Hop | null = null;
  private queued: { dx: number; dz: number } | null = null;
  private targetFacing = 0;
  private logOffset = 0;
  private landPulse = 0;
  private bumpPulse = 0;
  private idlePhase = Math.random() * TAU;
  private chargeRing: THREE.Mesh;
  private chargeMaterial: THREE.MeshBasicMaterial;
  private charging = false;
  private charge = 0;
  private events: PlayerEvent[] = [];

  constructor(scene: THREE.Scene, template: THREE.Object3D) {
    this.root.add(this.modelPivot);
    this.setCharacter(template);
    this.root.rotation.y = 0;
    scene.add(this.root);
    this.shadow = makeShadow(0.78, 0.58, 0.4);
    scene.add(this.shadow);
    this.chargeMaterial = new THREE.MeshBasicMaterial({
      color: 0x7ddc4c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.52, 28), this.chargeMaterial);
    this.chargeRing.rotation.x = -Math.PI / 2;
    this.chargeRing.visible = false;
    this.chargeRing.renderOrder = 2;
    scene.add(this.chargeRing);
    this.reset();
  }

  setCharacter(template: THREE.Object3D): void {
    this.modelPivot.clear();
    const model = instantiate(template);
    model.scale.setScalar(1.15);
    this.modelPivot.add(model);
  }

  reset(): void {
    this.row = 0;
    this.col = 0;
    this.x = 0;
    this.y = 0;
    this.facing = 0;
    this.targetFacing = 0;
    this.dead = false;
    this.deathCause = null;
    this.deathTime = 0;
    this.supportLog = null;
    this.hop = null;
    this.queued = null;
    this.logOffset = 0;
    this.landPulse = 0;
    this.bumpPulse = 0;
    this.charging = false;
    this.charge = 0;
    this.chargeRing.visible = false;
    this.events = [];
    this.root.position.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    this.root.rotation.set(0, 0, 0);
    this.modelPivot.position.set(0, 0, 0);
    this.modelPivot.rotation.set(0, Math.PI, 0);
    this.modelPivot.scale.set(1, 1, 1);
    this.shadow.position.set(0, 0.012, 0);
    this.shadow.scale.set(0.78, 0.58, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.4;
  }

  get hopping(): boolean {
    return this.hop !== null;
  }

  get progressRow(): number {
    return this.row;
  }

  beginCharge(): void {
    if (this.dead) return;
    this.charging = true;
    this.charge = 0;
    this.bumpPulse = 0;
  }

  setCharge(amount: number): void {
    this.charge = Math.max(0, Math.min(1, amount));
  }

  setChargeDirection(dx: number, dz: number): void {
    if (dz > 0) this.targetFacing = 0;
    else if (dz < 0) this.targetFacing = Math.PI;
    else if (dx > 0) this.targetFacing = -Math.PI / 2;
    else if (dx < 0) this.targetFacing = Math.PI / 2;
  }

  endCharge(): void {
    if (!this.charging) return;
    this.charging = false;
    this.charge = 0;
    this.chargeRing.visible = false;
    this.landPulse = Math.max(this.landPulse, 0.09);
  }

  takeEvents(): PlayerEvent[] {
    if (this.events.length === 0) return [];
    const events = this.events;
    this.events = [];
    return events;
  }

  tryMove(dx: number, dz: number, world: World): MoveResult {
    if (this.dead) return 'ignored';
    if (this.hop) {
      if (!this.queued) this.queued = { dx, dz };
      return 'moved';
    }
    return this.startHop(dx, dz, world);
  }

  private startHop(dx: number, dz: number, world: World): MoveResult {
    const targetRow = this.row + dz;
    if (targetRow < 0) {
      this.bumpPulse = 0.16;
      return 'blocked';
    }
    const baseCol = Math.round(this.x);
    const targetCol = Math.max(-Math.floor(COLS / 2), Math.min(Math.floor(COLS / 2), baseCol + dx));
    if (dx !== 0 && targetCol === baseCol && Math.abs(this.x - targetCol) > 0.55) {
      this.bumpPulse = 0.16;
      return 'blocked';
    }
    if (world.isBlocked(targetRow, targetCol)) {
      this.bumpPulse = 0.16;
      return 'blocked';
    }

    const fromY = this.y;
    const support = world.getSupport(targetRow, targetCol);
    this.hop = {
      fromX: this.x,
      fromZ: -this.row,
      fromY,
      toX: targetCol,
      toZ: -targetRow,
      toY: support?.height ?? 0,
      targetRow,
      targetCol,
      elapsed: 0,
    };
    this.supportLog = null;
    this.events.push({ type: 'jump', x: this.x, y: fromY, z: -this.row });
    if (dz > 0) this.targetFacing = 0;
    else if (dz < 0) this.targetFacing = Math.PI;
    else if (dx > 0) this.targetFacing = -Math.PI / 2;
    else if (dx < 0) this.targetFacing = Math.PI / 2;
    return 'moved';
  }

  update(dt: number, world: World): void {
    if (this.dead) {
      this.updateDeath(dt);
      return;
    }

    if (this.hop) {
      const hop = this.hop;
      hop.elapsed += dt;
      const s = Math.min(1, hop.elapsed / HOP_DURATION);
      this.x = hop.fromX + (hop.toX - hop.fromX) * s;
      this.row = s >= 1 ? hop.targetRow : this.row;
      this.col = s >= 1 ? hop.targetCol : this.col;
      const z = hop.fromZ + (hop.toZ - hop.fromZ) * s;
      this.root.position.x = this.x;
      this.root.position.z = z;
      this.y = hop.fromY * (1 - s) + hop.toY * s + Math.sin(Math.PI * s) * HOP_HEIGHT;
      this.root.position.y = this.y;

      const stretch = Math.sin(Math.PI * s);
      this.modelPivot.scale.set(1 - stretch * 0.06, 1 + stretch * 0.10, 1 - stretch * 0.06);
      this.shadow.position.x = this.x;
      this.shadow.position.y = 0.012;
      const shadowScale = 1 - stretch * 0.28;
      this.shadow.scale.set(0.78 * shadowScale, 0.58 * shadowScale, 1);
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.4 - stretch * 0.2;

      if (s >= 1) this.finishHop(world);
    } else {
      this.root.position.x = this.x;
      this.root.position.z = -this.row;
      this.root.position.y = this.y;
      this.shadow.position.x = this.x;
      this.shadow.position.y = this.y + 0.012;
    }

    if (!this.hop && this.supportLog) {
      const log = this.supportLog;
      if (world.isWrapped(log)) {
        this.die('water');
        return;
      }
      this.x = log.x + this.logOffset;
      this.root.position.x = this.x;
      if (Math.abs(this.x) > 10.6) {
        this.die('water');
        return;
      }
    }

    this.updateVisuals(dt);
  }

  private finishHop(world: World): void {
    if (!this.hop) return;
    const hop = this.hop;
    this.hop = null;
    this.row = hop.targetRow;
    this.col = hop.targetCol;
    this.x = hop.toX;
    this.root.position.set(this.x, hop.fromY, hop.toZ);

    const support: Support | null = world.getSupport(this.row, this.x);
    if (!support) {
      this.y = 0.02;
      this.die('water');
      return;
    }
    this.y = support.height;
    this.root.position.y = this.y;
    this.supportLog = support.log;
    if (support.log) this.logOffset = this.x - support.log.x;
    this.landPulse = 0.16;
    this.events.push({ type: 'land', x: this.x, y: this.y, z: -this.row });

    if (this.queued && !this.dead) {
      const next = this.queued;
      this.queued = null;
      this.startHop(next.dx, next.dz, world);
    }
  }

  die(cause: DeathCause): void {
    if (this.dead) return;
    this.dead = true;
    this.deathCause = cause;
    this.deathTime = 0;
    this.hop = null;
    this.queued = null;
    this.supportLog = null;
    this.endCharge();
  }

  private updateDeath(dt: number): void {
    this.deathTime += dt;
    const t = this.deathTime;
    if (this.deathCause === 'water') {
      this.y -= dt * 0.85;
      this.root.position.y = this.y;
      this.modelPivot.rotation.z += dt * 1.6;
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.32 - t * 0.5);
    } else if (this.deathCause === 'eagle') {
      this.y += dt * (2.2 + t * 2.2);
      this.root.position.y = this.y;
      this.root.rotation.z = Math.min(1.4, t * 2.4);
      this.root.rotation.x = Math.min(0.8, t * 1.4);
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.36 - t * 0.7);
    } else {
      const squash = Math.min(1, t * 8);
      this.modelPivot.scale.set(1 + squash * 0.35, Math.max(0.10, 1 - squash * 0.9), 1 + squash * 0.30);
      this.root.rotation.z = Math.min(0.9, t * 4);
      this.root.position.y = this.y + Math.sin(Math.min(Math.PI, t * 4)) * 0.22;
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32;
    }
  }

  private updateVisuals(dt: number): void {
    const diff = ((this.targetFacing - this.facing + Math.PI * 3) % TAU) - Math.PI;
    this.facing += diff * (1 - Math.exp(-dt * 20));
    this.modelPivot.rotation.y = Math.PI + this.facing;

    if (this.landPulse > 0) this.landPulse = Math.max(0, this.landPulse - dt);
    if (this.bumpPulse > 0) this.bumpPulse = Math.max(0, this.bumpPulse - dt);
    const land = this.landPulse > 0 ? Math.sin((this.landPulse / 0.16) * Math.PI) : 0;
    const bump = this.bumpPulse > 0 ? Math.sin((this.bumpPulse / 0.16) * Math.PI) : 0;
    if (!this.hop) {
      this.idlePhase += dt * 2.4;
      const idle = Math.sin(this.idlePhase) * 0.008;
      const charged = this.charging ? this.charge : 0;
      this.modelPivot.position.y = idle - charged * 0.018;
      this.modelPivot.scale.set(
        1 + land * 0.10 + bump * 0.06 + charged * 0.10,
        1 - land * 0.12 - bump * 0.05 - charged * 0.20,
        1 + land * 0.10 + charged * 0.10,
      );
    } else {
      this.modelPivot.position.y = 0;
    }

    const ringVisible = this.charging && !this.dead && !this.hop;
    this.chargeRing.visible = ringVisible;
    if (ringVisible) {
      const pulse = !this.reducedMotion && this.charge >= 0.999 ? Math.sin(performance.now() * 0.018) * 0.035 : 0;
      const scale = 0.88 + this.charge * 0.62 + pulse;
      this.chargeRing.position.set(this.root.position.x, this.y + 0.018, this.root.position.z);
      this.chargeRing.scale.set(scale, scale, 1);
      this.chargeMaterial.opacity = 0.28 + this.charge * 0.5;
      this.chargeMaterial.color.setHSL(0.29 - this.charge * 0.16, 0.88, 0.52 + this.charge * 0.06);
    }
  }
}
