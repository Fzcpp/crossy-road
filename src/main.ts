import * as THREE from 'three';
import { CHARACTERS, CHARACTER_BY_ID, EAGLE_CATCH, EAGLE_WARN, SAVE_KEY } from './config';
import { Sfx } from './audio';
import {
  buildCharacterThumbnails,
  CharacterTemplates,
  instantiate,
  loadCharacters,
  loadProp,
} from './models';
import { Player } from './player';
import { World } from './world';
import { applyLighting, box, mergeParts, SKY_PALETTES, SkySystem } from './visuals';

type GameState = 'loading' | 'menu' | 'playing' | 'paused' | 'dying' | 'over';

interface SaveData {
  coins: number;
  best: number;
  character: string;
  unlocked: string[];
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = $('stage') as HTMLCanvasElement;
const menuEl = $('menu');
const shopEl = $('shop');
const pauseEl = $('pause');
const overEl = $('over');
const hudCoinsEl = $('hud-coins');
const scoreEl = $('score');
const hudBestEl = $('hud-best');
const menuCoinsEl = $('menu-coins');
const menuBestEl = $('menu-best');
const menuRosterEl = $('menu-roster');
const menuCharNameEl = $('menu-char-name');
const menuCharLineEl = $('menu-char-line');
const playBtn = $('play-btn') as HTMLButtonElement;
const shopBtn = $('shop-btn') as HTMLButtonElement;
const shopGridEl = $('shop-grid');
const shopCoinsEl = $('shop-coins');
const shopCloseBtn = $('shop-close') as HTMLButtonElement;
const pauseBtn = $('pause-btn') as HTMLButtonElement;
const soundBtn = $('sound-btn') as HTMLButtonElement;
const resumeBtn = $('resume-btn') as HTMLButtonElement;
const pauseRestartBtn = $('pause-restart') as HTMLButtonElement;
const pauseExitBtn = $('pause-exit') as HTMLButtonElement;
const againBtn = $('again-btn') as HTMLButtonElement;
const overMenuBtn = $('over-menu-btn') as HTMLButtonElement;
const exitBtn = $('exit-btn') as HTMLButtonElement;
const overEyebrow = $('over-eyebrow');
const finalScoreEl = $('final-score');
const finalRowsEl = $('final-rows');
const finalCoinsEl = $('final-coins');
const finalBestEl = $('final-best');
const newRecordEl = $('new-record');
const eagleWarningEl = $('eagle-warning');
const chargeHudEl = $('charge-hud');
const chargeOrbEl = $('charge-orb');
const chargeArrowEl = $('charge-arrow');
const chargeLabelEl = $('charge-label');
const toastEl = $('toast');

/* ------------------------------------------------------------------ save */

function defaultSave(): SaveData {
  return { coins: 0, best: 0, character: 'chicken', unlocked: ['chicken'] };
}

function readSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const save = defaultSave();
    if (Number.isFinite(parsed.coins)) save.coins = Math.max(0, Math.floor(parsed.coins!));
    if (Number.isFinite(parsed.best)) save.best = Math.max(0, Math.floor(parsed.best!));
    if (Array.isArray(parsed.unlocked)) {
      const valid = parsed.unlocked.filter((id): id is string => typeof id === 'string' && CHARACTER_BY_ID.has(id));
      save.unlocked = [...new Set(['chicken', ...valid])];
    }
    if (typeof parsed.character === 'string' && CHARACTER_BY_ID.has(parsed.character) && save.unlocked.includes(parsed.character)) {
      save.character = parsed.character;
    }
    return save;
  } catch {
    return defaultSave();
  }
}

function persistSave(): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

let save = readSave();

/* ------------------------------------------------------------------ renderer + scene */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc6efff, 22, 62);
const sky = new SkySystem();
scene.add(sky.group);

const hemi = new THREE.HemisphereLight(0xd6f0ff, 0x7f8a5a, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff8e0, 2.25);
sun.position.set(-18, 34, 14);
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8ec8ff, 0.35);
fill.position.set(16, 8, -12);
scene.add(fill);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);

const sfx = new Sfx();
let state: GameState = 'loading';
let world: World;
let player: Player;
let templates: CharacterTemplates;
let coinTemplate: THREE.Object3D;
let eagleTemplate: THREE.Object3D;
let thumbs: Record<string, string> = {};
let stage: { group: THREE.Group; holder: THREE.Group; coins: THREE.Group; charId: string } | null = null;
let eagleGroup: THREE.Group | null = null;

let furthestRow = 0;
let idleTime = 0;
let runCoins = 0;
let deathTimer = 0;
let shake = 0;
let milestone = 25;
let menuTime = 0;
let toastTimer = 0;
let debugNoEagle = false;

/* ------------------------------------------------------------------ UI helpers */

function setState(next: GameState): void {
  state = next;
  document.body.className = `state-${next}`;
  menuEl.hidden = !(next === 'menu' || next === 'loading');
  pauseEl.hidden = next !== 'paused';
  overEl.hidden = next !== 'over';
  if (next !== 'menu' && next !== 'loading') shopEl.hidden = true;
}

function format(n: number): string {
  return Math.floor(n).toLocaleString('zh-CN');
}

function toast(text: string): void {
  toastEl.textContent = text;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 1600);
}

function updateSoundButton(): void {
  soundBtn.textContent = sfx.enabled ? '♪' : '×';
  soundBtn.classList.toggle('is-muted', !sfx.enabled);
  soundBtn.setAttribute('aria-label', sfx.enabled ? '关闭音效' : '开启音效');
  soundBtn.title = sfx.enabled ? '关闭音效' : '开启音效';
}

let lastScore = -1;
let lastCoins = -1;
let lastBest = -1;
function updateHud(force = false): void {
  const score = furthestRow;
  if (force || score !== lastScore) {
    scoreEl.textContent = format(score);
    lastScore = score;
  }
  if (force || runCoins !== lastCoins) {
    hudCoinsEl.textContent = format(runCoins);
    lastCoins = runCoins;
  }
  if (force || save.best !== lastBest) {
    hudBestEl.textContent = format(save.best);
    lastBest = save.best;
  }
}

function updateMenuUI(): void {
  menuCoinsEl.textContent = format(save.coins);
  menuBestEl.textContent = format(save.best);
  menuRosterEl.textContent = `${save.unlocked.length} / ${CHARACTERS.length}`;
  const character = CHARACTER_BY_ID.get(save.character) ?? CHARACTERS[0];
  menuCharNameEl.textContent = character.name;
  menuCharLineEl.textContent = character.line;
  if (stage && stage.charId !== character.id) setStageCharacter(character.id);
}

/* ------------------------------------------------------------------ stage */

function createStage(coin: THREE.Object3D): { group: THREE.Group; holder: THREE.Group; coins: THREE.Group; charId: string } {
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

  // A pair of chunky toy trees.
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

  // White picket fence along the back.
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
  group.add(staticMesh);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.28, 0.20, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2d4a8, roughness: 0.72, metalness: 0.02, flatShading: true }),
  );
  pedestal.position.y = 0.10;
  group.add(pedestal);

  const holder = new THREE.Group();
  holder.position.y = 0.20;
  group.add(holder);

  const coins = new THREE.Group();
  const coinSpots = [[-2.25, 1.45, -0.9], [2.3, 1.30, 0.15], [0.2, 1.55, -1.75]] as const;
  for (let i = 0; i < coinSpots.length; i++) {
    const mesh = coin.clone(true);
    mesh.scale.setScalar(0.82);
    mesh.position.set(coinSpots[i][0], coinSpots[i][1], coinSpots[i][2]);
    coins.add(mesh);
  }
  group.add(coins);

  scene.add(group);
  return { group, holder, coins, charId: '' };
}

function setStageCharacter(id: string): void {
  if (!stage) return;
  const template = templates[id];
  if (!template) return;
  stage.holder.clear();
  const model = instantiate(template);
  model.scale.setScalar(1.7);
  stage.holder.add(model);
  stage.charId = id;
}

/* ------------------------------------------------------------------ shop */

function renderShop(): void {
  shopCoinsEl.textContent = format(save.coins);
  shopGridEl.innerHTML = '';
  for (const character of CHARACTERS) {
    const unlocked = save.unlocked.includes(character.id);
    const selected = save.character === character.id;
    const affordable = save.coins >= character.price;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `shop-card${selected ? ' selected' : ''}${unlocked ? '' : ' locked'}${!unlocked && !affordable ? ' unaffordable' : ''}`;
    card.style.setProperty('--accent', character.color);

    const thumb = document.createElement('div');
    thumb.className = 'shop-thumb';
    const image = document.createElement('img');
    image.alt = character.name;
    image.src = thumbs[character.id] ?? '';
    thumb.appendChild(image);
    if (!unlocked) {
      const lock = document.createElement('span');
      lock.className = 'thumb-lock';
      lock.textContent = '?';
      thumb.appendChild(lock);
    }
    card.appendChild(thumb);

    if (selected) {
      const badge = document.createElement('span');
      badge.className = 'shop-card-badge';
      badge.textContent = '使用中';
      card.appendChild(badge);
    }

    const name = document.createElement('strong');
    name.className = 'shop-card-name';
    name.textContent = character.name;
    card.appendChild(name);

    const line = document.createElement('span');
    line.className = 'shop-card-line';
    line.textContent = character.line;
    card.appendChild(line);

    const status = document.createElement('span');
    status.className = 'shop-card-status';
    if (selected) status.textContent = '正在使用';
    else if (unlocked) status.textContent = '点击使用';
    else status.innerHTML = `<b>${character.price}</b> 金币`;
    card.appendChild(status);

    card.addEventListener('click', () => {
      if (unlocked) {
        if (!selected) {
          save.character = character.id;
          persistSave();
          sfx.ui();
          updateMenuUI();
          renderShop();
        }
        return;
      }
      if (save.coins < character.price) {
        sfx.deny();
        toast(`还差 ${character.price - save.coins} 金币`);
        return;
      }
      save.coins -= character.price;
      save.unlocked.push(character.id);
      save.character = character.id;
      persistSave();
      sfx.buy();
      updateMenuUI();
      renderShop();
      toast(`解锁 ${character.name}！`);
    });

    shopGridEl.appendChild(card);
  }
}

function openShop(): void {
  if (state !== 'menu') return;
  sfx.ui();
  renderShop();
  shopEl.hidden = false;
}

function closeShop(): void {
  shopEl.hidden = true;
  sfx.ui();
}

/* ------------------------------------------------------------------ game lifecycle */

function setVisibleGameplay(visible: boolean): void {
  if (!world || !player) return;
  world.setVisible(visible);
  player.root.visible = visible;
  player.shadow.visible = visible;
  if (stage) stage.group.visible = !visible;
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
}

function enterMenu(): void {
  cancelCharge();
  setVisibleGameplay(false);
  setState('menu');
  updateMenuUI();
}

function snapCamera(): void {
  camera.position.set(player.x * 0.92, 9.6, player.root.position.z + 5.4);
  camera.lookAt(player.x * 0.92, 0.15, player.root.position.z - 2.6);
}

function startRun(): void {
  if (!world || !player || state === 'loading' || !shopEl.hidden) return;
  cancelCharge();
  sfx.ensure();
  sfx.start();
  player.setCharacter(templates[save.character]);
  player.reset();
  world.reset();
  setVisibleGameplay(true);
  furthestRow = 0;
  idleTime = 0;
  runCoins = 0;
  deathTimer = 0;
  shake = 0;
  milestone = 25;
  lastScore = -1;
  lastCoins = -1;
  lastBest = -1;
  setState('playing');
  updateHud(true);
  snapCamera();
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
}

function bankRunCoins(): void {
  if (runCoins > 0) {
    save.coins += runCoins;
    runCoins = 0;
    persistSave();
  }
}

function transitionDeath(cause: 'car' | 'train' | 'water' | 'eagle'): void {
  if (state !== 'playing') return;
  cancelCharge();
  if (!player.dead) player.die(cause);
  setState('dying');
  deathTimer = 0;
  if (cause === 'car' || cause === 'train') {
    shake = 1;
    sfx.crash();
  } else if (cause === 'water') {
    sfx.splash();
  } else {
    sfx.eagle();
  }
  if (eagleGroup && cause === 'eagle') {
    eagleGroup.visible = true;
  }
}

function showGameOver(): void {
  const record = furthestRow > save.best;
  if (record) save.best = furthestRow;
  bankRunCoins();
  persistSave();
  finalScoreEl.textContent = format(furthestRow);
  finalRowsEl.textContent = format(furthestRow);
  finalCoinsEl.textContent = `+${format(lastRunCoins)}`;
  finalBestEl.textContent = format(save.best);
  newRecordEl.hidden = !record;
  const labels: Record<string, string> = {
    car: '被车撞飞了',
    train: '被火车撞飞了',
    water: '掉进河里了',
    eagle: '被老鹰叼走了',
  };
  overEyebrow.innerHTML = `<span class="dot"></span> ${labels[player.deathCause ?? 'car']}`;
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
  setState('over');
  updateHud(true);
  if (record) sfx.record();
}

let lastRunCoins = 0;

function restartFromOver(): void {
  startRun();
}

function pauseRun(): void {
  if (state !== 'playing') return;
  cancelCharge();
  setState('paused');
  eagleWarningEl.hidden = true;
  updateHud(true);
}

function resumeRun(): void {
  if (state !== 'paused') return;
  setState('playing');
}

function exitToHub(): void {
  cancelCharge();
  if (runCoins > 0 && (state === 'paused' || state === 'playing')) {
    save.coins += runCoins;
    persistSave();
    runCoins = 0;
  }
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'lowpoly:exit', game: 'crossy-road' }, '*');
    return;
  }
  if (history.length > 1) history.back();
  else window.location.reload();
}

/* ------------------------------------------------------------------ input */

interface ChargeState {
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  amount: number;
  dx: number;
  dz: number;
}

let charge: ChargeState | null = null;

function hop(dx: number, dz: number): void {
  if (state !== 'playing' || !player) return;
  const result = player.tryMove(dx, dz, world);
  if (result === 'moved') sfx.hop();
  else if (result === 'blocked') sfx.bump();
}

function directionForDrag(dx: number, dy: number): { dx: number; dz: number } {
  const threshold = 16;
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > threshold) {
    return { dx: dx < 0 ? -1 : 1, dz: 0 };
  }
  if (dy > threshold) return { dx: 0, dz: -1 };
  return { dx: 0, dz: 1 };
}

function updateChargeDirection(dir: { dx: number; dz: number }): void {
  let arrow = '↑';
  let label = '松手向前跳';
  if (dir.dz < 0) {
    arrow = '↓';
    label = '松手向后跳';
  } else if (dir.dx > 0) {
    arrow = '→';
    label = '松手向右跳';
  } else if (dir.dx < 0) {
    arrow = '←';
    label = '松手向左跳';
  }
  chargeArrowEl.textContent = arrow;
  chargeLabelEl.textContent = label;
  if (player) player.setChargeDirection(dir.dx, dir.dz);
}

function beginCharge(event: PointerEvent): void {
  if (state !== 'playing' || charge || !player) return;
  charge = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startedAt: performance.now(),
    amount: 0,
    dx: 0,
    dz: 1,
  };
  player.beginCharge();
  updateChargeDirection({ dx: 0, dz: 1 });
  chargeOrbEl.style.setProperty('--charge', '0%');
  chargeHudEl.classList.remove('is-full');
  chargeHudEl.hidden = false;
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
}

function updateCharge(): void {
  if (!charge) return;
  charge.amount = Math.min(1, (performance.now() - charge.startedAt) / 520);
  player.setCharge(charge.amount);
  chargeOrbEl.style.setProperty('--charge', `${Math.round(charge.amount * 100)}%`);
  chargeHudEl.classList.toggle('is-full', charge.amount >= 0.999);
}

function finishCharge(commit: boolean): void {
  if (!charge) return;
  const dir = { dx: charge.dx, dz: charge.dz };
  charge = null;
  if (player) player.endCharge();
  chargeHudEl.hidden = true;
  chargeHudEl.classList.remove('is-full');
  if (commit && state === 'playing') hop(dir.dx, dir.dz);
}

function cancelCharge(): void {
  finishCharge(false);
}

window.addEventListener('keydown', (event) => {
  const code = event.code;
  const handled = [
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS',
    'Space', 'Enter', 'KeyP', 'Escape', 'KeyR', 'KeyM',
  ].includes(code);
  if (handled) event.preventDefault();

  if (code === 'KeyM') {
    sfx.toggle();
    updateSoundButton();
    return;
  }

  if (event.repeat) return;

  if (code === 'Escape') {
    if (!shopEl.hidden) {
      closeShop();
      return;
    }
    if (state === 'playing') {
      pauseRun();
      return;
    }
    if (state === 'paused') {
      resumeRun();
      return;
    }
    return;
  }

  if (code === 'KeyP') {
    if (state === 'playing') pauseRun();
    else if (state === 'paused') resumeRun();
    return;
  }

  if (code === 'Enter' || code === 'Space') {
    if (state === 'menu') {
      startRun();
      return;
    }
    if (state === 'over') {
      restartFromOver();
      return;
    }
    if (state === 'paused') {
      resumeRun();
      return;
    }
    if (state === 'playing' && code === 'Space') {
      hop(0, 1);
      return;
    }
  }

  if (code === 'KeyR') {
    if (state === 'over') restartFromOver();
    else if (state === 'paused') startRun();
    return;
  }

  if (state !== 'playing') return;
  if (code === 'ArrowUp' || code === 'KeyW') hop(0, 1);
  else if (code === 'ArrowDown' || code === 'KeyS') hop(0, -1);
  else if (code === 'ArrowLeft' || code === 'KeyA') hop(-1, 0);
  else if (code === 'ArrowRight' || code === 'KeyD') hop(1, 0);
});

canvas.addEventListener('pointerdown', (event) => {
  if (state !== 'playing') return;
  event.preventDefault();
  beginCharge(event);
});

canvas.addEventListener('pointermove', (event) => {
  if (!charge || event.pointerId !== charge.pointerId) return;
  const dir = directionForDrag(event.clientX - charge.startX, event.clientY - charge.startY);
  charge.dx = dir.dx;
  charge.dz = dir.dz;
  updateChargeDirection(dir);
});

canvas.addEventListener('pointerup', (event) => {
  if (!charge || event.pointerId !== charge.pointerId) return;
  const dir = directionForDrag(event.clientX - charge.startX, event.clientY - charge.startY);
  charge.dx = dir.dx;
  charge.dz = dir.dz;
  updateChargeDirection(dir);
  finishCharge(true);
});

canvas.addEventListener('pointercancel', (event) => {
  if (!charge || event.pointerId !== charge.pointerId) return;
  cancelCharge();
});

window.addEventListener('blur', cancelCharge);

$('touch-pad').addEventListener('pointerdown', (event) => {
  const target = (event.target as HTMLElement).closest('[data-dir]') as HTMLElement | null;
  if (!target) return;
  event.preventDefault();
  cancelCharge();
  const dir = target.dataset.dir;
  if (dir === 'up') hop(0, 1);
  else if (dir === 'down') hop(0, -1);
  else if (dir === 'left') hop(-1, 0);
  else if (dir === 'right') hop(1, 0);
});

/* ------------------------------------------------------------------ UI wiring */

playBtn.addEventListener('click', startRun);
shopBtn.addEventListener('click', openShop);
shopCloseBtn.addEventListener('click', closeShop);
exitBtn.addEventListener('click', exitToHub);
pauseBtn.addEventListener('click', () => {
  if (state === 'playing') pauseRun();
  else if (state === 'paused') resumeRun();
});
soundBtn.addEventListener('click', () => {
  sfx.toggle();
  updateSoundButton();
});
resumeBtn.addEventListener('click', resumeRun);
pauseRestartBtn.addEventListener('click', startRun);
pauseExitBtn.addEventListener('click', exitToHub);
againBtn.addEventListener('click', restartFromOver);
overMenuBtn.addEventListener('click', () => {
  lastRunCoins = 0;
  enterMenu();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state === 'playing') pauseRun();
});

/* ------------------------------------------------------------------ camera */

function updateGameCamera(dt: number): void {
  const px = player.root.position.x;
  const pz = player.root.position.z;
  const follow = 1 - Math.exp(-dt * 6.5);
  camera.position.x += (px * 0.92 - camera.position.x) * follow;
  camera.position.z += (pz + 5.4 - camera.position.z) * follow;
  camera.position.y += (9.6 - camera.position.y) * follow;
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 3.2);
    camera.position.x += (Math.random() - 0.5) * shake * 0.36;
    camera.position.y += (Math.random() - 0.5) * shake * 0.20;
  }
  camera.lookAt(px * 0.92, 0.15, pz - 2.6);
}

function updateMenuCamera(dt: number): void {
  menuTime += dt;
  const angle = Math.sin(menuTime * 0.23) * 0.42;
  camera.position.set(Math.sin(angle) * 5.4 - 0.35, 3.15, Math.cos(angle) * 5.4);
  camera.lookAt(-0.9, 1.15, 0);
  if (stage) {
    stage.holder.rotation.y = Math.sin(menuTime * 0.7) * 0.10;
    stage.holder.position.y = 0.20 + Math.sin(menuTime * 1.5) * 0.018;
    stage.coins.rotation.y += dt * 0.85;
    stage.coins.children.forEach((coin, index) => {
      coin.rotation.y += dt * 1.9;
      coin.position.y = 1.25 + index * 0.12 + Math.sin(menuTime * 2 + index) * 0.08;
    });
  }
}

/* ------------------------------------------------------------------ eagle */

function updateEagle(): void {
  if (!eagleGroup) return;
  if (state === 'playing' && idleTime > EAGLE_WARN) {
    const t = performance.now() * 0.001;
    eagleGroup.visible = true;
    eagleGroup.position.set(
      player.root.position.x + Math.sin(t * 2.1) * 3.1,
      player.root.position.y + 3.1 + Math.sin(t * 2.7) * 0.25,
      player.root.position.z - 1.6 + Math.cos(t * 2.1) * 1.5,
    );
    eagleGroup.rotation.y = t * 2.0;
    eagleGroup.rotation.z = Math.sin(t * 2.6) * 0.08;
  } else if (state === 'dying' && player.deathCause === 'eagle') {
    eagleGroup.visible = true;
    eagleGroup.position.set(player.root.position.x, player.root.position.y + 1.0, player.root.position.z);
    eagleGroup.rotation.y = Math.PI;
    eagleGroup.rotation.z = 0;
  } else {
    eagleGroup.visible = false;
  }
}

/* ------------------------------------------------------------------ loop */

const clock = new THREE.Clock();

function paletteIndex(): number {
  if (state === 'menu' || state === 'loading') return 1;
  return (Math.floor(furthestRow / 55) + 1) % SKY_PALETTES.length;
}

function frame(): void {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state === 'loading') {
    const palette = SKY_PALETTES[1];
    sky.setPalette(palette);
    sky.update(dt, camera);
    applyLighting(scene, hemi, sun, palette, dt);
    renderer.render(scene, camera);
    return;
  }

  const phase = paletteIndex();
  const palette = SKY_PALETTES[phase];
  sky.setPalette(palette);
  sky.update(dt, camera);
  applyLighting(scene, hemi, sun, palette, dt);

  if (state === 'menu') {
    updateMenuCamera(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'playing' || state === 'dying') {
    if (state === 'playing') {
      world.ensureRows(player.row);
      updateCharge();
    }
    world.update(dt);
    player.update(dt, world);

    if (state === 'playing') {
      if (player.row > furthestRow) {
        furthestRow = player.row;
        idleTime = 0;
        if (furthestRow >= milestone) {
          toast(`${milestone} 格！`);
          milestone += 25;
        }
      } else {
        idleTime += dt;
      }

      if (!player.dead) {
        const picked = world.pickCoins(player.row, player.x);
        if (picked > 0) {
          runCoins += picked;
          sfx.coin();
        }
      }

      if (player.dead) {
        transitionDeath(player.deathCause ?? 'water');
      } else if (!player.hopping) {
        if (world.checkTrainHit(player.row, player.x)) {
          player.die('train');
          transitionDeath('train');
        } else if (world.checkVehicleHit(player.row, player.x)) {
          player.die('car');
          transitionDeath('car');
        } else if (!debugNoEagle && idleTime > EAGLE_CATCH) {
          player.die('eagle');
          transitionDeath('eagle');
        }
      }

      eagleWarningEl.hidden = debugNoEagle || !(state === 'playing' && idleTime > EAGLE_WARN);
      const trainWarnings = world.consumeTrainWarnings();
      if (trainWarnings > 0) sfx.bell();
      updateHud();
    } else {
      deathTimer += dt;
      if (deathTimer > 1.25) {
        lastRunCoins = runCoins;
        showGameOver();
      }
    }

    updateEagle();
    updateGameCamera(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  if (state === 'over') {
    // Keep the aftermath alive, but very slowly.
    world.update(dt * 0.25);
    updateGameCamera(dt);
    eagleWarningEl.hidden = true;
    renderer.render(scene, camera);
  }
}

/* ------------------------------------------------------------------ boot */

function fit(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

async function boot(): Promise<void> {
  try {
    const [loadedTemplates, coin, eagle] = await Promise.all([
      loadCharacters(),
      loadProp('coin'),
      loadProp('eagle'),
    ]);
    templates = loadedTemplates;
    coinTemplate = coin;
    eagleTemplate = eagle;

    thumbs = buildCharacterThumbnails(renderer, templates);
    stage = createStage(coinTemplate);

    world = new World(coinTemplate);
    world.setVisible(false);
    scene.add(world.group);

    player = new Player(scene, templates[save.character]);
    player.root.visible = false;
    player.shadow.visible = false;

    eagleGroup = new THREE.Group();
    const eagleModel = instantiate(eagleTemplate);
    eagleModel.scale.setScalar(0.95);
    eagleGroup.add(eagleModel);
    eagleGroup.visible = false;
    scene.add(eagleGroup);

    playBtn.disabled = false;
    playBtn.textContent = '开始过马路';
    updateSoundButton();
    updateHud(true);
    enterMenu();

    const params = new URLSearchParams(location.search);
    if (params.get('hud') === '0') $('hud').style.display = 'none';
    if (params.get('autostart') === '1') startRun();

    (window as any).__crossy = {
      get world() { return world; },
      get player() { return player; },
      get state() { return state; },
      get save() { return save; },
      get furthestRow() { return furthestRow; },
      get idle() { return idleTime; },
      start: startRun,
      pause: pauseRun,
      setIdle: (value: number) => { idleTime = value; },
      noEagle: (value: boolean) => { debugNoEagle = value; },
      teleport: (row: number, x = 0) => {
        player.row = row;
        player.col = Math.round(x);
        player.x = x;
        player.y = 0;
        player.supportLog = null;
        player.root.position.set(x, 0, -row);
        snapCamera();
      },
      setCharacter: (id: string) => {
        if (!CHARACTER_BY_ID.has(id)) throw new Error(`unknown character: ${id}`);
        save.character = id;
        if (!save.unlocked.includes(id)) save.unlocked.push(id);
        persistSave();
        updateMenuUI();
      },
      cover: (width = 1600, height = 900) => {
        const previous = new THREE.Vector2();
        renderer.getSize(previous);
        const pixelRatio = renderer.getPixelRatio();
        const aspect = camera.aspect;
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL('image/png');
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(previous.x, previous.y, false);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        return url;
      },
    };
  } catch (error) {
    console.error('crossy-road failed to load', error);
    playBtn.textContent = '角色载入失败';
    playBtn.disabled = true;
  }
}

window.addEventListener('resize', fit);
fit();
boot();
requestAnimationFrame(frame);
