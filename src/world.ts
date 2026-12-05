import * as THREE from 'three';
import { COLS, LILY_TOP, LOG_TOP, TERRAIN_WIDTH, TRAFFIC_WIDTH } from './config';
import {
  box,
  getBlobTexture,
  getWaterTexture,
  makeLabelTexture,
  makeLogMesh,
  makeShadow,
  makeTrainMesh,
  makeVehicleMesh,
  mergeParts,
  VehicleKind,
} from './visuals';
import { TerrainPlanner, RowType } from './terrain';
import { Theme, themeForRow } from './themes';

export type { RowType } from './terrain';

export interface Support {
  height: number;
  log: LogObject | null;
}

interface Vehicle {
  mesh: THREE.Group;
  x: number;
  len: number;
  speed: number;
}

export interface LogObject {
  mesh: THREE.Group;
  x: number;
  len: number;
  speed: number;
  dir: number;
}

interface Lily {
  x: number;
  height: number;
}

interface CoinItem {
  mesh: THREE.Object3D;
  baseY: number;
  phase: number;
}

interface Train {
  mesh: THREE.Group;
  x: number;
  speed: number;
  dir: number;
  state: 'idle' | 'warn' | 'pass';
  timer: number;
}

export interface TrainEvent {
  kind: 'warn' | 'pass';
  row: number;
}

export interface Row {
  index: number;
  z: number;
  type: RowType;
  theme: Theme;
  group: THREE.Group;
  blocked: Set<number>;
  vehicles: Vehicle[];
  logs: LogObject[];
  lilies: Lily[];
  coins: CoinItem[];
  train?: Train;
  lamps?: THREE.MeshBasicMaterial[];
  trainGlow?: THREE.MeshBasicMaterial;
  staticMeshes: THREE.Mesh[];
  extraMaterials: THREE.Material[];
  extraTextures: THREE.Texture[];
}

const TREE_SCALE_MIN = 0.85;
const TREE_SCALE_MAX = 1.2;
const COIN_Y = 0.035;
const TRAIN_LENGTH = 10.8;
const TRAIN_HIT_HALF = 5.55;
const RAIL_LAMP_X = 4.8;

const STATIC_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
});

const GLOW_MATERIAL = new THREE.MeshBasicMaterial({
  vertexColors: true,
  toneMapped: false,
});

const SOFT_SHADOW_MATERIAL = new THREE.MeshBasicMaterial({
  map: getBlobTexture(),
  transparent: true,
  depthWrite: false,
  color: 0x000000,
  opacity: 0.18,
});

const DIRT_COLOR_FALLBACK = 0x7a5a35;
const VEHICLE_COLORS = [0xe85d4a, 0xf2c744, 0x4a8fe8, 0x54c9a8, 0xf08a3c, 0xf2f0e8, 0xd85da8, 0x6fbf55, 0x8a5bd6];
const TRAIN_COLORS = [0x3d6fa8, 0xb84a45, 0xd9a62e];

export class World {
  readonly group = new THREE.Group();
  readonly rows = new Map<number, Row>();
  time = 0;
  nextRow = -3;
  coinPickups = 0;
  recordRow = 0;

  private coinTemplate: THREE.Object3D;
  private planner = new TerrainPlanner();
  private wrappedLogs = new Set<LogObject>();
  private trainEvents: TrainEvent[] = [];
  private waterMaterials = new Map<number, THREE.MeshStandardMaterial>();

  constructor(coinTemplate: THREE.Object3D) {
    this.coinTemplate = coinTemplate;
  }

  setRecordRow(row: number): void {
    this.recordRow = Math.max(0, Math.floor(row));
  }

  reset(): void {
    for (const row of this.rows.values()) this.disposeRow(row);
    this.rows.clear();
    this.group.clear();
    this.time = 0;
    this.nextRow = -3;
    this.coinPickups = 0;
    this.planner.reset();
    this.wrappedLogs.clear();
    this.trainEvents = [];

    for (let index = -3; index <= 2; index++) {
      this.createRow(index, 'grass');
    }
    this.nextRow = 3;
    this.ensureRows(0);
  }

  ensureRows(playerRow: number): void {
    let guard = 0;
    while (this.nextRow <= playerRow + 30 && guard++ < 160) {
      const index = this.nextRow;
      const type = this.planner.choose(index, this.difficultyAt(index));
      this.createRow(index, type);
      this.nextRow = index + 1;
    }
    for (const [index, row] of [...this.rows.entries()]) {
      if (index < playerRow - 8) {
        this.disposeRow(row);
        this.rows.delete(index);
      }
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.wrappedLogs.clear();
    const water = getWaterTexture();
    water.offset.x = (water.offset.x - dt * 0.018) % 1;

    for (const row of this.rows.values()) {
      for (const vehicle of row.vehicles) {
        vehicle.x += vehicle.speed * dt;
        const margin = vehicle.len / 2 + 1.1;
        if (vehicle.speed > 0 && vehicle.x > TRAFFIC_WIDTH / 2 + margin) {
          vehicle.x = -TRAFFIC_WIDTH / 2 - margin;
        } else if (vehicle.speed < 0 && vehicle.x < -TRAFFIC_WIDTH / 2 - margin) {
          vehicle.x = TRAFFIC_WIDTH / 2 + margin;
        }
        vehicle.mesh.position.x = vehicle.x;
      }

      for (const log of row.logs) {
        log.x += log.speed * dt;
        const margin = log.len / 2 + 0.9;
        if (log.dir > 0 && log.x > TRAFFIC_WIDTH / 2 + margin) {
          this.wrappedLogs.add(log);
          log.x = -TRAFFIC_WIDTH / 2 - margin;
        } else if (log.dir < 0 && log.x < -TRAFFIC_WIDTH / 2 - margin) {
          this.wrappedLogs.add(log);
          log.x = TRAFFIC_WIDTH / 2 + margin;
        }
        log.mesh.position.x = log.x;
      }

      for (const coin of row.coins) {
        coin.mesh.rotation.y += dt * 0.9;
        coin.mesh.position.y = coin.baseY + Math.sin(this.time * 2.2 + coin.phase) * 0.014;
      }

      if (row.train) this.updateTrain(row, dt);
    }
  }

  private updateTrain(row: Row, dt: number): void {
    const train = row.train!;
    const active = train.state === 'warn' || train.state === 'pass';
    if (row.lamps) {
      for (const lamp of row.lamps) lamp.color.setHex(active ? 0xff3b2f : 0x421713);
    }
    if (row.trainGlow) row.trainGlow.opacity = active ? 0.16 : 0;

    if (train.state === 'idle') {
      train.timer -= dt;
      if (train.timer <= 0) {
        train.state = 'warn';
        train.timer = 2.15;
        this.trainEvents.push({ kind: 'warn', row: row.index });
      }
      return;
    }

    if (train.state === 'warn') {
      train.timer -= dt;
      if (train.timer <= 0) {
        train.state = 'pass';
        train.mesh.visible = true;
        train.x = -train.dir * (TRAFFIC_WIDTH / 2 + 7.0);
        train.mesh.position.x = train.x;
        train.speed = 22 + this.difficultyAt(row.index) * 10;
        this.trainEvents.push({ kind: 'pass', row: row.index });
      }
      return;
    }

    train.x += train.dir * train.speed * dt;
    train.mesh.position.x = train.x;
    if (Math.abs(train.x) > TRAFFIC_WIDTH / 2 + 8.2) {
      train.state = 'idle';
      train.timer = 3.4 + Math.random() * 5;
      train.mesh.visible = false;
    }
  }

  getSupport(rowIndex: number, x: number): Support | null {
    const row = this.rows.get(rowIndex);
    if (!row) return { height: 0, log: null };
    if (row.type !== 'water') return { height: 0, log: null };
    for (const log of row.logs) {
      if (Math.abs(x - log.x) <= log.len / 2 - 0.12) return { height: LOG_TOP, log };
    }
    for (const lily of row.lilies) {
      if (Math.abs(x - lily.x) <= 0.27) return { height: lily.height, log: null };
    }
    return null;
  }

  isWrapped(log: LogObject | null): boolean {
    return Boolean(log && this.wrappedLogs.has(log));
  }

  isBlocked(rowIndex: number, col: number): boolean {
    const row = this.rows.get(rowIndex);
    return Boolean(row && row.blocked.has(col));
  }

  checkVehicleHit(rowIndex: number, x: number): boolean {
    const row = this.rows.get(rowIndex);
    if (!row) return false;
    for (const vehicle of row.vehicles) {
      if (Math.abs(x - vehicle.x) < vehicle.len / 2 + 0.20) return true;
    }
    return false;
  }

  checkTrainHit(rowIndex: number, x: number): boolean {
    const row = this.rows.get(rowIndex);
    const train = row?.train;
    if (!train || train.state !== 'pass') return false;
    return Math.abs(x - train.x) < TRAIN_HIT_HALF;
  }

  pickCoins(rowIndex: number, x: number): number {
    const row = this.rows.get(rowIndex);
    if (!row || row.coins.length === 0) return 0;
    let picked = 0;
    for (let i = row.coins.length - 1; i >= 0; i--) {
      const coin = row.coins[i];
      if (Math.abs(coin.mesh.position.x - x) > 0.38) continue;
      row.group.remove(coin.mesh);
      row.coins.splice(i, 1);
      picked++;
    }
    this.coinPickups += picked;
    return picked;
  }

  consumeTrainEvents(): TrainEvent[] {
    const events = this.trainEvents;
    this.trainEvents = [];
    return events;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  themeAt(rowIndex: number): Theme {
    return themeForRow(rowIndex);
  }

  private difficultyAt(index: number): number {
    return Math.min(1, Math.max(0, (index - 8) / 240));
  }

  private createRow(index: number, type: RowType): Row {
    const theme = themeForRow(index);
    const group = new THREE.Group();
    group.position.z = -index;
    const row: Row = {
      index,
      z: -index,
      type,
      theme,
      group,
      blocked: new Set(),
      vehicles: [],
      logs: [],
      lilies: [],
      coins: [],
      staticMeshes: [],
      extraMaterials: [],
      extraTextures: [],
    };

    if (type === 'grass') this.buildGrass(row);
    else if (type === 'road') this.buildRoad(row);
    else if (type === 'water') this.buildWater(row);
    else this.buildRail(row);

    if (index === this.recordRow && this.recordRow > 0) this.buildRecordArch(row);

    this.rows.set(index, row);
    this.group.add(group);
    return row;
  }

  private buildGrass(row: Row): void {
    const theme = row.theme;
    const baseColor = theme.grass[Math.abs(row.index) % theme.grass.length];
    const base = new THREE.Mesh(
      this.paintGeometry(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), baseColor),
      STATIC_MATERIAL,
    );
    base.position.y = -0.26;
    row.group.add(base);
    row.staticMeshes.push(base);

    const dirt = new THREE.Mesh(
      this.paintGeometry(new THREE.BoxGeometry(TERRAIN_WIDTH - 0.26, 0.20, 1.01), theme.dirt || DIRT_COLOR_FALLBACK),
      STATIC_MATERIAL,
    );
    dirt.position.y = -0.62;
    row.group.add(dirt);
    row.staticMeshes.push(dirt);

    if (row.index < 3) {
      const welcomeParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        this.addFlower(welcomeParts, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 0.5, theme);
      }
      if (row.index === 0) this.addBush(welcomeParts, -4.6, -0.15, theme);
      if (row.index === 1) this.addBush(welcomeParts, 4.2, 0.1, theme);
      const mesh = new THREE.Mesh(mergeParts(welcomeParts), STATIC_MATERIAL);
      row.group.add(mesh);
      row.staticMeshes.push(mesh);
      return;
    }

    const parts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];
    const shadowParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const patchX = (Math.random() - 0.5) * (TERRAIN_WIDTH - 2);
      const patchZ = (Math.random() - 0.5) * 0.55;
      const patchColor = new THREE.Color(baseColor).multiplyScalar(Math.random() < 0.5 ? 1.08 : 0.90).getHex();
      parts.push(box(0.45 + Math.random() * 0.75, 0.018, 0.32 + Math.random() * 0.45, patchX, 0.008, patchZ, patchColor));
    }
    const treeEnd = theme.treeChance;
    const rockEnd = treeEnd + theme.rockChance;
    const bushEnd = rockEnd + theme.bushChance;
    const flowerEnd = bushEnd + theme.flowerChance;

    for (let col = -10; col <= 10; col++) {
      const x = col + (Math.random() - 0.5) * 0.2;
      const z = (Math.random() - 0.5) * 0.42;
      const roll = Math.random();
      const playable = col >= -9 && col <= 9;
      if (roll < treeEnd) {
        const scale = TREE_SCALE_MIN + Math.random() * (TREE_SCALE_MAX - TREE_SCALE_MIN);
        this.addTree(parts, x, z, scale, theme.treeVariant, theme);
        this.addSoftShadow(shadowParts, x, z, 0.78 * scale);
        if (playable) row.blocked.add(col);
      } else if (roll < rockEnd) {
        this.addRock(parts, x, z, theme);
        this.addSoftShadow(shadowParts, x, z, 0.46);
        if (playable) row.blocked.add(col);
      } else if (roll < bushEnd) {
        this.addBush(parts, x, z, theme);
      } else if (roll < flowerEnd) {
        this.addFlower(parts, x, z, theme);
      } else if (theme.id === 'autumn' && roll < flowerEnd + 0.025) {
        this.addLeafPile(parts, x, z, theme);
      } else if (theme.id === 'snow' && roll < flowerEnd + 0.022) {
        this.addSnowPile(parts, x, z);
      } else if (theme.id === 'desert' && roll < flowerEnd + 0.02) {
        this.addRock(parts, x, z, theme);
      }
    }

    if (theme.lampChance > 0 && Math.random() < theme.lampChance) {
      this.addStreetLamp(parts, glowParts, Math.random() < 0.5 ? -4.8 : 4.8, 0.32);
    }

    if (parts.length) {
      const mesh = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
      row.group.add(mesh);
      row.staticMeshes.push(mesh);
    }
    if (glowParts.length) {
      const glow = new THREE.Mesh(mergeParts(glowParts), GLOW_MATERIAL);
      row.group.add(glow);
      row.staticMeshes.push(glow);
    }
    if (shadowParts.length) {
      const shadows = new THREE.Mesh(mergeParts(shadowParts), SOFT_SHADOW_MATERIAL);
      shadows.renderOrder = 1;
      row.group.add(shadows);
      row.staticMeshes.push(shadows);
    }

    if (row.index >= 4 && Math.random() < 0.22) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) {
        this.addCoin(row, col, COIN_Y);
        if (Math.random() < 0.5) {
          const neighbor = col + (Math.random() < 0.5 ? -1 : 1);
          if (!row.blocked.has(neighbor) && Math.abs(neighbor) <= 9) this.addCoin(row, neighbor, COIN_Y + 0.02);
        }
      }
    }
  }

  private buildRoad(row: Row): void {
    const theme = row.theme;
    const base = new THREE.Mesh(
      this.paintGeometry(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), theme.road),
      STATIC_MATERIAL,
    );
    base.position.y = -0.26;
    row.group.add(base);
    row.staticMeshes.push(base);

    const parts: THREE.BufferGeometry[] = [];
    for (let x = -TERRAIN_WIDTH / 2 + 0.5; x < TERRAIN_WIDTH / 2; x += 1.35) {
      parts.push(box(0.58, 0.012, 0.075, x, 0.012, 0.455, 0xd9d4b8));
    }
    for (const side of [-1, 1]) {
      parts.push(box(0.42, 0.012, 0.09, side * (TERRAIN_WIDTH / 2 - 0.7), 0.012, 0.455, 0xe8e2c6));
    }
    const markings = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
    row.group.add(markings);
    row.staticMeshes.push(markings);

    const diff = this.difficultyAt(row.index);
    const count = 2 + Math.floor(Math.random() * 2) + (diff > 0.55 ? 1 : 0);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = (1.55 + Math.random() * 1.15 + diff * 2.0) * dir;
    const spacing = TRAFFIC_WIDTH / count;
    for (let i = 0; i < count; i++) {
      const kind: VehicleKind = Math.random() < 0.56 ? 'car' : Math.random() < 0.62 ? 'truck' : 'bus';
      const color = VEHICLE_COLORS[Math.floor(Math.random() * VEHICLE_COLORS.length)];
      const mesh = new THREE.Group();
      mesh.add(makeVehicleMesh(kind, color));
      const shadow = makeShadow(kind === 'car' ? 1.85 : kind === 'truck' ? 3.0 : 2.85, 0.84, 0.28);
      shadow.position.y = 0.015;
      mesh.add(shadow);
      const len = kind === 'car' ? 1.58 : kind === 'truck' ? 2.72 : 2.65;
      const x = -TRAFFIC_WIDTH / 2 + spacing * (i + 0.5) + (Math.random() - 0.5) * 0.8;
      mesh.position.set(x, 0, 0);
      mesh.rotation.y = dir < 0 ? Math.PI : 0;
      row.group.add(mesh);
      row.vehicles.push({ mesh, x, len, speed });
    }

    if (Math.random() < 0.07) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) this.addCoin(row, col, COIN_Y);
    }
  }

  private buildWater(row: Row): void {
    const theme = row.theme;
    const water = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.46, 1.01), this.waterMaterial(theme));
    water.position.y = -0.24;
    row.group.add(water);
    row.staticMeshes.push(water);

    const parts: THREE.BufferGeometry[] = [];
    // Darker river lip and irregular white foam patches, as in the original.
    for (const side of [-1, 1]) {
      parts.push(box(TERRAIN_WIDTH, 0.035, 0.07, 0, 0.018, side * 0.49, 0x2588a8));
      for (let i = 0; i < 3; i++) {
        const x = (Math.random() - 0.5) * (TERRAIN_WIDTH - 1.2);
        parts.push(box(0.24 + Math.random() * 0.48, 0.012, 0.10 + Math.random() * 0.12, x, 0.025, side * (0.35 + Math.random() * 0.08), 0xe8fbff));
      }
    }
    for (let i = 0; i < 2; i++) {
      const x = (Math.random() - 0.5) * (TERRAIN_WIDTH - 3);
      parts.push(box(0.35 + Math.random() * 0.55, 0.012, 0.12 + Math.random() * 0.16, x, 0.025, (Math.random() - 0.5) * 0.6, 0xe8fbff));
    }
    for (let i = 0; i < 2; i++) {
      if (Math.random() < 0.36) continue;
      const x = (Math.random() - 0.5) * (COLS - 3);
      const lilyGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.10, 7);
      lilyGeo.translate(x, LILY_TOP - 0.05, (Math.random() - 0.5) * 0.22);
      parts.push(this.paintGeometry(lilyGeo, theme.id === 'snow' ? 0x7fb7aa : 0x4f9c3d));
      if (Math.random() < 0.4) {
        parts.push(box(0.12, 0.08, 0.12, x + 0.03, LILY_TOP + 0.04, 0, theme.flower[1]));
      }
      row.lilies.push({ x, height: LILY_TOP });
    }

    const diff = this.difficultyAt(row.index);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = (0.95 + Math.random() * 0.8 + diff * 1.5) * dir;
    const len = [2, 2.5, 3, 3.5, 4][Math.floor(Math.random() * 5)];
    const gap = 0.9 + Math.random() * 0.8;
    const count = Math.ceil(TRAFFIC_WIDTH / (len + gap));
    const spacing = TRAFFIC_WIDTH / count + gap * 0.2;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Group();
      mesh.add(makeLogMesh(len));
      const shadow = makeShadow(len * 1.05, 0.62, 0.22);
      shadow.position.y = 0.015;
      mesh.add(shadow);
      const x = -TRAFFIC_WIDTH / 2 + spacing * (i + 0.5) + (Math.random() - 0.5) * 0.5;
      mesh.position.set(x, 0.11, 0);
      row.group.add(mesh);
      row.logs.push({ mesh, x, len, speed, dir });
    }

    if (parts.length) {
      const mesh = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
      row.group.add(mesh);
      row.staticMeshes.push(mesh);
    }
  }

  private buildRail(row: Row): void {
    const theme = row.theme;
    const base = new THREE.Mesh(
      this.paintGeometry(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), theme.railBed),
      STATIC_MATERIAL,
    );
    base.position.y = -0.26;
    row.group.add(base);
    row.staticMeshes.push(base);

    const parts: THREE.BufferGeometry[] = [];
    for (let x = -TERRAIN_WIDTH / 2 + 0.2; x < TERRAIN_WIDTH / 2; x += 0.62) {
      parts.push(box(0.20, 0.075, 0.86, x, 0.035, 0, 0x6d4b32));
    }
    for (const z of [-0.24, 0.24]) {
      parts.push(box(TERRAIN_WIDTH, 0.075, 0.075, 0, 0.10, z, 0x9aa3ad));
    }

    // Striped signal poles and black crossbucks, like the original level art.
    for (const side of [-1, 1]) {
      const x = side * RAIL_LAMP_X;
      for (let i = 0; i < 5; i++) {
        parts.push(box(0.12, 0.24, 0.12, x, 0.12 + i * 0.24, 0.47, i % 2 === 0 ? 0xe64f3c : 0xf5f2e8));
      }
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.BoxGeometry(0.64, 0.075, 0.075);
        bar.rotateZ(angle);
        bar.translate(x, 1.28, 0.47);
        parts.push(this.paintGeometry(bar, 0x20242a));
      }
    }
    const track = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
    row.group.add(track);
    row.staticMeshes.push(track);

    const lamps: THREE.MeshBasicMaterial[] = [];
    for (const side of [-1, 1]) {
      const lampMaterial = new THREE.MeshBasicMaterial({ color: 0x421713 });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.10), lampMaterial);
      lamp.position.set(side * RAIL_LAMP_X, 1.02, 0.47);
      row.group.add(lamp);
      lamps.push(lampMaterial);
    }
    row.lamps = lamps;

    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xff3b2f,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowGeometry = new THREE.PlaneGeometry(TERRAIN_WIDTH, 0.9);
    glowGeometry.rotateX(-Math.PI / 2);
    glowGeometry.translate(0, 0.16, 0);
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    row.group.add(glow);
    row.staticMeshes.push(glow);
    row.extraMaterials.push(glowMaterial);
    row.trainGlow = glowMaterial;

    const trainDir = Math.random() < 0.5 ? 1 : -1;
    const trainMesh = new THREE.Group();
    const body = makeTrainMesh(TRAIN_COLORS[Math.floor(Math.random() * TRAIN_COLORS.length)]);
    trainMesh.rotation.y = trainDir < 0 ? Math.PI : 0;
    trainMesh.add(body);
    const shadow = makeShadow(TRAIN_LENGTH, 0.9, 0.3);
    shadow.position.y = 0.02;
    trainMesh.add(shadow);
    trainMesh.visible = false;
    row.group.add(trainMesh);
    row.train = {
      mesh: trainMesh,
      x: 0,
      speed: 0,
      dir: trainDir,
      state: 'idle',
      timer: 2.5 + Math.random() * 5,
    };

    if (Math.random() < 0.07) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) this.addCoin(row, col, COIN_Y);
    }
  }

  private buildRecordArch(row: Row): void {
    const parts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      parts.push(box(0.20, 3.42, 0.20, side * 9.2, 1.71, 0, 0xfff2c9));
      parts.push(box(0.42, 0.14, 0.42, side * 9.2, 0.07, 0, 0x31402a));
      parts.push(box(0.34, 0.16, 0.34, side * 9.2, 3.46, 0, 0xffd447));
    }
    parts.push(box(18.6, 0.16, 0.18, 0, 3.35, 0, 0xffd447));
    for (const x of [-5.6, -2.8, 0, 2.8, 5.6]) {
      parts.push(box(0.16, 0.30, 0.08, x, 3.10, 0.05, 0xff6d6d));
    }
    const arch = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
    row.group.add(arch);
    row.staticMeshes.push(arch);

    const texture = makeLabelTexture(`最高纪录 ${this.recordRow - 1}`, '#ffd447');
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.8), material);
    banner.position.set(0, 2.82, 0.14);
    row.group.add(banner);
    row.staticMeshes.push(banner);
    row.extraMaterials.push(material);
    row.extraTextures.push(texture);
  }

  private addCoin(row: Row, col: number, y: number): void {
    const mesh = this.coinTemplate.clone(true);
    mesh.position.set(col, y, 0);
    mesh.rotation.y = Math.random() * Math.PI;
    row.group.add(mesh);
    row.coins.push({ mesh, baseY: y, phase: Math.random() * Math.PI * 2 });
  }

  private findFreeCoinCol(row: Row): number | null {
    for (let attempt = 0; attempt < 8; attempt++) {
      const col = Math.floor(Math.random() * (COLS - 2)) - Math.floor((COLS - 2) / 2);
      if (!row.blocked.has(col)) return col;
    }
    return null;
  }

  private addTree(
    parts: THREE.BufferGeometry[],
    x: number,
    z: number,
    scale: number,
    variant: Theme['treeVariant'],
    theme: Theme,
  ): void {
    const green = theme.tree[Math.floor(Math.random() * theme.tree.length)];
    if (variant === 'cactus') {
      parts.push(box(0.24 * scale, 1.12 * scale, 0.24 * scale, x, 0.56 * scale, z, green));
      parts.push(box(0.48 * scale, 0.16 * scale, 0.20 * scale, x, 0.78 * scale, z, green));
      parts.push(box(0.18 * scale, 0.40 * scale, 0.18 * scale, x + 0.25 * scale, 0.84 * scale, z, green));
      parts.push(box(0.16 * scale, 0.36 * scale, 0.16 * scale, x - 0.22 * scale, 0.62 * scale, z, green));
      if (Math.random() < 0.5) {
        parts.push(box(0.10 * scale, 0.08 * scale, 0.10 * scale, x, 1.14 * scale, z, theme.flower[0]));
      }
      return;
    }

    parts.push(box(0.16 * scale, 0.55 * scale, 0.16 * scale, x, 0.275 * scale, z, theme.trunk));
    if (variant === 'pine') {
      parts.push(box(0.60 * scale, 0.40 * scale, 0.60 * scale, x, 0.66 * scale, z, green));
      parts.push(box(0.46 * scale, 0.38 * scale, 0.46 * scale, x, 0.96 * scale, z, green));
      parts.push(box(0.30 * scale, 0.34 * scale, 0.30 * scale, x, 1.24 * scale, z, green));
      if (theme.id === 'snow') {
        parts.push(box(0.62 * scale, 0.055 * scale, 0.62 * scale, x, 0.88 * scale, z, 0xf4fbfd));
        parts.push(box(0.48 * scale, 0.05 * scale, 0.48 * scale, x, 1.17 * scale, z, 0xf4fbfd));
        parts.push(box(0.32 * scale, 0.05 * scale, 0.32 * scale, x, 1.43 * scale, z, 0xf4fbfd));
      }
    } else {
      parts.push(box(0.56 * scale, 0.48 * scale, 0.56 * scale, x, 0.73 * scale, z, green));
      parts.push(box(0.42 * scale, 0.38 * scale, 0.42 * scale, x, 1.05 * scale, z, green));
      parts.push(box(0.22 * scale, 0.20 * scale, 0.22 * scale, x, 1.30 * scale, z, green));
      if (theme.id === 'snow') {
        parts.push(box(0.58 * scale, 0.055 * scale, 0.58 * scale, x, 0.98 * scale, z, 0xf4fbfd));
        parts.push(box(0.44 * scale, 0.05 * scale, 0.44 * scale, x, 1.26 * scale, z, 0xf4fbfd));
      }
    }
  }

  private addSoftShadow(parts: THREE.BufferGeometry[], x: number, z: number, size: number): void {
    const geometry = new THREE.PlaneGeometry(size, size * 0.9);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(x, 0.014, z);
    parts.push(geometry);
  }

  private addRock(parts: THREE.BufferGeometry[], x: number, z: number, theme: Theme): void {
    parts.push(box(0.40, 0.26, 0.34, x, 0.13, z, theme.rock));
    parts.push(box(0.22, 0.16, 0.20, x + 0.10, 0.24, z + 0.04, new THREE.Color(theme.rock).multiplyScalar(0.92).getHex()));
    if (theme.id === 'snow') parts.push(box(0.38, 0.05, 0.32, x, 0.28, z, 0xf4fbfd));
  }

  private addBush(parts: THREE.BufferGeometry[], x: number, z: number, theme: Theme): void {
    parts.push(box(0.30, 0.24, 0.28, x - 0.05, 0.12, z, theme.bush));
    parts.push(box(0.24, 0.20, 0.24, x + 0.10, 0.14, z + 0.03, theme.bush));
    parts.push(box(0.18, 0.14, 0.18, x + 0.02, 0.26, z - 0.04, theme.bush));
  }

  private addFlower(parts: THREE.BufferGeometry[], x: number, z: number, theme: Theme): void {
    parts.push(box(0.035, 0.20, 0.035, x, 0.10, z, 0x3d7d2f));
    parts.push(box(0.11, 0.09, 0.11, x, 0.235, z, theme.flower[Math.floor(Math.random() * theme.flower.length)]));
  }

  private addLeafPile(parts: THREE.BufferGeometry[], x: number, z: number, theme: Theme): void {
    for (let i = 0; i < 3; i++) {
      parts.push(box(0.18, 0.05, 0.16, x + (Math.random() - 0.5) * 0.3, 0.03, z + (Math.random() - 0.5) * 0.3, theme.tree[i % theme.tree.length]));
    }
  }

  private addSnowPile(parts: THREE.BufferGeometry[], x: number, z: number): void {
    parts.push(box(0.34, 0.08, 0.30, x, 0.04, z, 0xf4fbfd));
    parts.push(box(0.20, 0.06, 0.18, x + 0.12, 0.07, z + 0.03, 0xffffff));
  }

  private addStreetLamp(
    parts: THREE.BufferGeometry[],
    glowParts: THREE.BufferGeometry[],
    x: number,
    z: number,
  ): void {
    parts.push(box(0.08, 1.75, 0.08, x, 0.87, z, 0x303841));
    parts.push(box(0.52, 0.06, 0.08, x + (x < 0 ? 0.23 : -0.23), 1.74, z, 0x303841));
    glowParts.push(box(0.16, 0.13, 0.16, x + (x < 0 ? 0.48 : -0.48), 1.68, z, 0xffe8a3));
  }

  private paintGeometry(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
    geometry.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }

  private waterMaterial(theme: Theme): THREE.MeshStandardMaterial {
    let material = this.waterMaterials.get(theme.water);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        map: getWaterTexture(),
        color: theme.water,
        roughness: 0.34,
        metalness: 0.06,
      });
      this.waterMaterials.set(theme.water, material);
    }
    return material;
  }

  private disposeRow(row: Row): void {
    this.group.remove(row.group);
    for (const mesh of row.staticMeshes) mesh.geometry.dispose();
    row.lamps?.forEach((material) => material.dispose());
    row.extraMaterials.forEach((material) => material.dispose());
    row.extraTextures.forEach((texture) => texture.dispose());
  }
}
