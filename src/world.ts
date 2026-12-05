import * as THREE from 'three';
import { COLS, LILY_TOP, LOG_TOP, TERRAIN_WIDTH, TRAFFIC_WIDTH } from './config';
import {
  box,
  getWaterTexture,
  makeLogMesh,
  makeShadow,
  makeTrainMesh,
  makeVehicleMesh,
  mergeParts,
  VehicleKind,
} from './visuals';

export type RowType = 'grass' | 'road' | 'water' | 'rail';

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

export interface Row {
  index: number;
  z: number;
  type: RowType;
  group: THREE.Group;
  blocked: Set<number>;
  vehicles: Vehicle[];
  logs: LogObject[];
  lilies: Lily[];
  coins: CoinItem[];
  train?: Train;
  lamps?: THREE.MeshBasicMaterial[];
  lampMeshes?: THREE.Mesh[];
  staticMeshes: THREE.Mesh[];
}

const GRASS_COLORS = [0x7ac74f, 0x75c14b, 0x82d05a, 0x70bd47];
const TREE_GREENS = [0x3f9d3a, 0x4caf46, 0x358c34, 0x58b74d];
const VEHICLE_COLORS = [0xe85d4a, 0xf2c744, 0x4a8fe8, 0x54c9a8, 0xf08a3c, 0xf2f0e8, 0xd85da8];
const TRAIN_COLORS = [0x3d6fa8, 0xb84a45, 0xd9a62e];
const COIN_Y = 0.55;

const STATIC_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
});

const WATER_MATERIAL = new THREE.MeshStandardMaterial({
  map: getWaterTexture(),
  color: 0xffffff,
  roughness: 0.34,
  metalness: 0.06,
  flatShading: false,
});

const DIRT_COLOR = 0x7a5a35;
const ASPHALT_COLOR = 0x3d424c;
const RAIL_BED_COLOR = 0x5b544a;

export class World {
  readonly group = new THREE.Group();
  readonly rows = new Map<number, Row>();
  time = 0;
  nextRow = -3;
  trainWarnings = 0;
  coinPickups = 0;

  private coinTemplate: THREE.Object3D;
  private currentHazard: RowType = 'road';
  private hazardLeft = 0;
  private grassLeft = 0;
  private hazardsSinceWater = 0;
  private wrappedLogs = new Set<LogObject>();

  constructor(coinTemplate: THREE.Object3D) {
    this.coinTemplate = coinTemplate;
  }

  reset(): void {
    for (const row of this.rows.values()) this.disposeRow(row);
    this.rows.clear();
    this.group.clear();
    this.time = 0;
    this.nextRow = -3;
    this.trainWarnings = 0;
    this.coinPickups = 0;
    this.currentHazard = 'road';
    this.hazardLeft = 0;
    this.grassLeft = 0;
    this.hazardsSinceWater = 0;
    this.wrappedLogs.clear();

    for (let index = -3; index <= 2; index++) {
      this.createRow(index, 'grass');
    }
    this.nextRow = 3;
    this.ensureRows(0);
  }

  get difficulty(): number {
    return Math.min(1, Math.max(0, (this.nextRow - 8) / 240));
  }

  ensureRows(playerRow: number): void {
    let guard = 0;
    while (this.nextRow <= playerRow + 30 && guard++ < 160) {
      const index = this.nextRow;
      this.createRow(index, this.chooseType(index));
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
        coin.mesh.rotation.y += dt * 2.4;
        coin.mesh.position.y = coin.baseY + Math.sin(this.time * 2.6 + coin.phase) * 0.055;
      }

      if (row.train) this.updateTrain(row, dt);
    }
  }

  private updateTrain(row: Row, dt: number): void {
    const train = row.train!;
    const active = train.state === 'warn' || train.state === 'pass';
    const blink = active && Math.floor(this.time * 9) % 2 === 0;
    if (row.lamps) {
      for (const lamp of row.lamps) lamp.color.setHex(blink ? 0xff3b2f : 0x4a1410);
      if (row.lampMeshes) {
        for (const lamp of row.lampMeshes) (lamp.material as THREE.MeshBasicMaterial).color.setHex(blink ? 0xff3b2f : 0x4a1410);
      }
    }

    if (train.state === 'idle') {
      train.timer -= dt;
      if (train.timer <= 0) {
        train.state = 'warn';
        train.timer = 2.1;
        this.trainWarnings++;
      }
      return;
    }

    if (train.state === 'warn') {
      train.timer -= dt;
      if (train.timer <= 0) {
        train.state = 'pass';
        train.mesh.visible = true;
        train.x = -train.dir * (TRAFFIC_WIDTH / 2 + 5.2);
        train.speed = 22 + this.difficulty * 10;
      }
      return;
    }

    train.x += train.dir * train.speed * dt;
    train.mesh.position.x = train.x;
    if (Math.abs(train.x) > TRAFFIC_WIDTH / 2 + 6.2) {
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
    return Math.abs(x - train.x) < 4.1;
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

  consumeTrainWarnings(): number {
    const value = this.trainWarnings;
    this.trainWarnings = 0;
    return value;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  private chooseType(index: number): RowType {
    if (index < 3) return 'grass';
    if (index === 3) {
      this.currentHazard = 'road';
      this.hazardLeft = 1;
      this.grassLeft = 0;
      return 'road';
    }
    if (this.hazardLeft > 0) {
      const type = this.currentHazard;
      this.hazardLeft--;
      if (this.hazardLeft === 0) this.grassLeft = 2 + (Math.random() < 0.35 ? 1 : 0);
      return type;
    }
    if (this.grassLeft > 0) {
      this.grassLeft--;
      return 'grass';
    }

    const diff = this.difficulty;
    let hazard: RowType | null = null;
    if (this.hazardsSinceWater >= 3) {
      hazard = 'water';
    } else {
      const roll = Math.random();
      if (roll < 0.40) hazard = 'road';
      else if (roll < 0.40 + 0.24) hazard = 'water';
      else if (roll < 0.40 + 0.24 + 0.12 + diff * 0.04) hazard = 'rail';
    }

    if (!hazard) {
      this.grassLeft = 1;
      return 'grass';
    }

    if (hazard === 'water') this.hazardsSinceWater = 0;
    else this.hazardsSinceWater++;
    this.currentHazard = hazard;
    this.hazardLeft = this.segmentLength(hazard, diff) - 1;
    if (this.hazardLeft === 0) this.grassLeft = 2 + (Math.random() < 0.35 ? 1 : 0);
    return hazard;
  }

  private segmentLength(type: RowType, diff: number): number {
    if (type === 'road') {
      let length = 1;
      if (Math.random() < 0.55) length++;
      if (diff > 0.45 && Math.random() < 0.34) length++;
      return length;
    }
    if (type === 'water') {
      let length = 1;
      if (Math.random() < 0.45 + diff * 0.2) length++;
      if (diff > 0.4 && Math.random() < 0.22) length++;
      return length;
    }
    return Math.random() < 0.20 + diff * 0.12 ? 2 : 1;
  }

  private createRow(index: number, type: RowType): Row {
    const group = new THREE.Group();
    group.position.z = -index;
    const row: Row = {
      index,
      z: -index,
      type,
      group,
      blocked: new Set(),
      vehicles: [],
      logs: [],
      lilies: [],
      coins: [],
      staticMeshes: [],
    };

    if (type === 'grass') this.buildGrass(row);
    else if (type === 'road') this.buildRoad(row);
    else if (type === 'water') this.buildWater(row);
    else this.buildRail(row);

    this.rows.set(index, row);
    this.group.add(group);
    return row;
  }

  private buildGrass(row: Row): void {
    const baseColor = GRASS_COLORS[Math.abs(row.index) % GRASS_COLORS.length];
    const base = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), STATIC_MATERIAL);
    base.geometry = this.paintBox(base.geometry, baseColor);
    base.position.y = -0.26;
    row.group.add(base);
    row.staticMeshes.push(base);

    const dirt = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH - 0.26, 0.20, 1.01), STATIC_MATERIAL);
    dirt.geometry = this.paintBox(dirt.geometry, DIRT_COLOR);
    dirt.position.y = -0.62;
    row.group.add(dirt);
    row.staticMeshes.push(dirt);

    if (row.index < 3) {
      const welcomeParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        this.addFlower(welcomeParts, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 0.5);
      }
      if (row.index === 0) this.addBush(welcomeParts, -4.6, -0.15);
      if (row.index === 1) this.addBush(welcomeParts, 4.2, 0.1);
      const mesh = new THREE.Mesh(mergeParts(welcomeParts), STATIC_MATERIAL);
      row.group.add(mesh);
      row.staticMeshes.push(mesh);
      return;
    }

    const parts: THREE.BufferGeometry[] = [];
    for (let col = -10; col <= 10; col++) {
      const x = col + (Math.random() - 0.5) * 0.2;
      const z = (Math.random() - 0.5) * 0.42;
      const roll = Math.random();
      const playable = col >= -9 && col <= 9;
      if (roll < 0.072) {
        this.addTree(parts, x, z, 0.85 + Math.random() * 0.35, Math.random() < 0.32 ? 'pine' : 'round');
        if (playable) row.blocked.add(col);
      } else if (roll < 0.118) {
        this.addRock(parts, x, z);
        if (playable) row.blocked.add(col);
      } else if (roll < 0.19) {
        this.addBush(parts, x, z);
      } else if (roll < 0.30) {
        this.addFlower(parts, x, z);
      }
    }

    if (parts.length) {
      const mesh = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
      row.group.add(mesh);
      row.staticMeshes.push(mesh);
    }

    if (row.index >= 6 && Math.random() < 0.17) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) this.addCoin(row, col, COIN_Y);
    }
  }

  private buildRoad(row: Row): void {
    const base = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), STATIC_MATERIAL);
    base.geometry = this.paintBox(base.geometry, ASPHALT_COLOR);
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

    const diff = this.difficulty;
    const count = 2 + Math.floor(Math.random() * 2) + (diff > 0.55 ? 1 : 0);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = (1.55 + Math.random() * 1.15 + diff * 2.0) * dir;
    const spacing = TRAFFIC_WIDTH / count;
    for (let i = 0; i < count; i++) {
      const kind: VehicleKind = Math.random() < 0.56 ? 'car' : Math.random() < 0.62 ? 'truck' : 'bus';
      const color = VEHICLE_COLORS[Math.floor(Math.random() * VEHICLE_COLORS.length)];
      const mesh = new THREE.Group();
      const vehicle = makeVehicleMesh(kind, color);
      mesh.add(vehicle);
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

    if (Math.random() < 0.055) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) this.addCoin(row, col, COIN_Y);
    }
  }

  private buildWater(row: Row): void {
    const water = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.46, 1.01), WATER_MATERIAL);
    water.position.y = -0.24;
    row.group.add(water);
    row.staticMeshes.push(water);

    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) {
      if (Math.random() < 0.36) continue;
      const x = (Math.random() - 0.5) * (COLS - 3);
      const lilyGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.10, 7);
      lilyGeo.translate(x, LILY_TOP - 0.05, (Math.random() - 0.5) * 0.22);
      parts.push(this.paintGeometry(lilyGeo, 0x4f9c3d));
      if (Math.random() < 0.4) {
        parts.push(box(0.12, 0.08, 0.12, x + 0.03, LILY_TOP + 0.04, 0, 0xff8fb5));
      }
      row.lilies.push({ x, height: LILY_TOP });
    }

    const diff = this.difficulty;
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
  }

  private buildRail(row: Row): void {
    const base = new THREE.Mesh(new THREE.BoxGeometry(TERRAIN_WIDTH, 0.52, 1.01), STATIC_MATERIAL);
    base.geometry = this.paintBox(base.geometry, RAIL_BED_COLOR);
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
    const track = new THREE.Mesh(mergeParts(parts), STATIC_MATERIAL);
    row.group.add(track);
    row.staticMeshes.push(track);

    const lamps: THREE.MeshBasicMaterial[] = [];
    const lampMeshes: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.84, 0.12), STATIC_MATERIAL);
      post.geometry = this.paintBox(post.geometry, 0x2f333b);
      post.position.set(side * 9.1, 0.42, 0.34);
      row.group.add(post);
      row.staticMeshes.push(post);

      const material = new THREE.MeshBasicMaterial({ color: 0x4a1410 });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.10), material);
      lamp.position.set(side * 9.1, 0.94, 0.34);
      row.group.add(lamp);
      lamps.push(material);
      lampMeshes.push(lamp);
    }
    row.lamps = lamps;
    row.lampMeshes = lampMeshes;

    const trainDir = Math.random() < 0.5 ? 1 : -1;
    const trainMesh = new THREE.Group();
    const body = makeTrainMesh(TRAIN_COLORS[Math.floor(Math.random() * TRAIN_COLORS.length)]);
    trainMesh.rotation.y = trainDir < 0 ? Math.PI : 0;
    trainMesh.add(body);
    const shadow = makeShadow(8.0, 0.9, 0.3);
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

    if (Math.random() < 0.06) {
      const col = this.findFreeCoinCol(row);
      if (col !== null) this.addCoin(row, col, COIN_Y);
    }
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

  private addTree(parts: THREE.BufferGeometry[], x: number, z: number, scale: number, variant: 'round' | 'pine'): void {
    parts.push(box(0.18 * scale, 0.46 * scale, 0.18 * scale, x, 0.23 * scale, z, 0x8a5a33));
    const green = TREE_GREENS[Math.floor(Math.random() * TREE_GREENS.length)];
    if (variant === 'pine') {
      parts.push(box(0.66 * scale, 0.42 * scale, 0.66 * scale, x, 0.53 * scale, z, green));
      parts.push(box(0.50 * scale, 0.40 * scale, 0.50 * scale, x, 0.83 * scale, z, green));
      parts.push(box(0.32 * scale, 0.36 * scale, 0.32 * scale, x, 1.10 * scale, z, green));
    } else {
      parts.push(box(0.64 * scale, 0.44 * scale, 0.64 * scale, x, 0.64 * scale, z, green));
      parts.push(box(0.46 * scale, 0.34 * scale, 0.46 * scale, x, 0.95 * scale, z, green));
      parts.push(box(0.22 * scale, 0.16 * scale, 0.22 * scale, x, 1.16 * scale, z, green));
    }
  }

  private addRock(parts: THREE.BufferGeometry[], x: number, z: number): void {
    parts.push(box(0.40, 0.26, 0.34, x, 0.13, z, 0x9a9a92));
    parts.push(box(0.22, 0.16, 0.20, x + 0.10, 0.24, z + 0.04, 0x8a8a82));
  }

  private addBush(parts: THREE.BufferGeometry[], x: number, z: number): void {
    const green = TREE_GREENS[(Math.floor(Math.random() * TREE_GREENS.length) + 1) % TREE_GREENS.length];
    parts.push(box(0.30, 0.24, 0.28, x - 0.05, 0.12, z, green));
    parts.push(box(0.24, 0.20, 0.24, x + 0.10, 0.14, z + 0.03, green));
    parts.push(box(0.18, 0.14, 0.18, x + 0.02, 0.26, z - 0.04, green));
  }

  private addFlower(parts: THREE.BufferGeometry[], x: number, z: number): void {
    const colors = [0xffd34a, 0xff7a9a, 0xffffff, 0xff9b3d, 0xb28cff];
    parts.push(box(0.035, 0.20, 0.035, x, 0.10, z, 0x3d7d2f));
    parts.push(box(0.11, 0.09, 0.11, x, 0.235, z, colors[Math.floor(Math.random() * colors.length)]));
  }

  private paintBox(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
    return this.paintGeometry(geometry, color);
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

  private disposeRow(row: Row): void {
    this.group.remove(row.group);
    for (const mesh of row.staticMeshes) mesh.geometry.dispose();
    row.lamps?.forEach((material) => material.dispose());
  }
}
