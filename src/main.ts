import * as THREE from 'three';
import { CHARACTERS, CHARACTER_BY_ID, EAGLE_CATCH, EAGLE_WARN } from './config';
import { Sfx } from './audio';
import { buildCharacterThumbnails, type CharacterTemplates, type GameAssets, loadGameAssets } from './models';
import { Player } from './player';
import { World } from './world';
import { applyLighting, SKY_PALETTES, SkySystem } from './visuals';
import {
  SAVE_KEY,
  WELCOME_COINS,
  allCharactersUnlocked,
  persistSave,
  readSave,
  recordRun,
  type SaveData,
} from './save';
import { directionForDrag, directionMeta, type MoveDirection } from './input';
import { createStage, setStageCharacter, type Stage } from './stage';
import { Particles } from './particles';
import { THEMES, themeIndexForRow, themeForRow } from './themes';

type GameState = 'loading' | 'menu' | 'playing' | 'paused' | 'dying' | 'over' | 'error';
type Modal = 'shop' | 'records' | 'tutorial';

interface ChargeState {
  source: 'pointer' | 'keyboard';
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  amount: number;
  dir: MoveDirection;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = $('stage') as HTMLCanvasElement;
const menuEl = $('menu');
const shopEl = $('shop');
const pauseEl = $('pause');
const overEl = $('over');
const tutorialEl = $('tutorial');
const recordsEl = $('records');
const bootErrorEl = $('boot-error');
const hudCoinsEl = $('hud-coins');
const scoreEl = $('score');
const hudBestEl = $('hud-best');
const coinPillEl = $('coin-pill');
const menuCoinsEl = $('menu-coins');
const menuBestEl = $('menu-best');
const menuRosterEl = $('menu-roster');
const menuCharNameEl = $('menu-char-name');
const menuCharLineEl = $('menu-char-line');
const playBtn = $('play-btn') as HTMLButtonElement;
const shopBtn = $('shop-btn') as HTMLButtonElement;
const recordsBtn = $('records-btn') as HTMLButtonElement;
const helpBtn = $('help-btn') as HTMLButtonElement;
const shopGridEl = $('shop-grid');
const shopCoinsEl = $('shop-coins');
const shopCloseBtn = $('shop-close') as HTMLButtonElement;
const recordsCloseBtn = $('records-close') as HTMLButtonElement;
const recordsStatsEl = $('record-stats');
const scoreListEl = $('score-list');
const tutorialStartBtn = $('tutorial-start') as HTMLButtonElement;
const tutorialCloseBtn = $('tutorial-close') as HTMLButtonElement;
const welcomeNoteEl = $('welcome-note');
const bootProgressEl = $('boot-progress');
const bootProgressFillEl = $('boot-progress-fill');
const reloadBtn = $('reload-btn') as HTMLButtonElement;
const bootExitBtn = $('boot-exit') as HTMLButtonElement;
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
const trainWarningEl = $('train-warning');
const chargeHudEl = $('charge-hud');
const chargeOrbEl = $('charge-orb');
const chargeArrowEl = $('charge-arrow');
const chargeLabelEl = $('charge-label');
const toastEl = $('toast');

const TUTORIAL_KEY = 'crossy-road-tutorial-v1';
let isNewPlayer = false;
try {
  isNewPlayer = localStorage.getItem(SAVE_KEY) === null;
} catch {}
let save: SaveData = readSave();

function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return true;
  }
}

function markTutorialSeen(): void {
  try {
    localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {}
}

/* ------------------------------------------------------------------ renderer + scene */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc6efff, 22, 62);
const sky = new SkySystem();
scene.add(sky.group);

const hemi = new THREE.HemisphereLight(0xd6f0ff, 0x7f8a5a, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff8e0, 2.25);
sun.position.set(-18, 34, 14);
sun.castShadow = true;
const shadowResolution = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
sun.shadow.mapSize.set(shadowResolution, shadowResolution);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 90;
sun.shadow.camera.left = -20;
sun.shadow.camera.right = 20;
sun.shadow.camera.top = 20;
sun.shadow.camera.bottom = -20;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.025;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0x8ec8ff, 0.35);
fill.position.set(16, 8, -12);
scene.add(fill);

function updateSunFocus(x: number, z: number): void {
  sun.position.set(x - 18, 34, z + 14);
  sun.target.position.set(x, 0, z);
  sun.target.updateMatrixWorld();
}
updateSunFocus(0, 0);

const CAMERA_YAW = 0.18;
const CAMERA_SIN = Math.sin(CAMERA_YAW);
const CAMERA_COS = Math.cos(CAMERA_YAW);
const CAMERA_HEIGHT = 12.4;
const CAMERA_BACK = 7.0;
const CAMERA_LOOK_AHEAD = 3.4;
const CAMERA_TARGET_Y = 0.15;
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
camera.position.set(0, 3.15, 5.4);
camera.lookAt(-0.9, 1.15, 0);

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;
motionQuery.addEventListener?.('change', (event) => {
  reducedMotion = event.matches;
  if (player) player.reducedMotion = reducedMotion;
});

const sfx = new Sfx();

let state: GameState = 'loading';
let world: World | null = null;
let player: Player | null = null;
let templates: CharacterTemplates = {};
let coinTemplate: THREE.Object3D | null = null;
let eagleTemplate: THREE.Object3D | null = null;
let stage: Stage | null = null;
let particles: Particles | null = null;
let eagleGroup: THREE.Group | null = null;
let thumbs: Record<string, string> = {};
let bootStarted = false;

let furthestRow = 0;
let idleTime = 0;
let runCoins = 0;
let lastRunCoins = 0;
let deathTimer = 0;
let shake = 0;
let milestone = 25;
let nextCoinMilestone = 10;
let lastThemeIndex = 0;
let recordRow = 0;
let recordPassed = false;
let recordCelebrated = false;
let menuTime = 0;
let toastTimer = 0;
let toastQueue: string[] = [];
let toastShowing = false;
let trainWarningTimer = 0;
let trainSteamCooldown = 0;
let debugNoEagle = false;
let activeModal: Modal | null = null;
let modalReturnFocus: HTMLElement | null = null;
let charge: ChargeState | null = null;
let chargeFullPlayed = false;

/* ------------------------------------------------------------------ ui helpers */

function format(n: number): string {
  return Math.floor(n).toLocaleString('zh-CN');
}

function toast(text: string): void {
  toastQueue.push(text);
  if (toastShowing) return;
  showNextToast();
}

function showNextToast(): void {
  const next = toastQueue.shift();
  if (!next) {
    toastShowing = false;
    toastEl.hidden = true;
    return;
  }
  toastShowing = true;
  toastEl.textContent = next;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
    toastShowing = false;
    if (toastQueue.length > 0) window.setTimeout(showNextToast, 120);
  }, 1600);
}

function clearToasts(): void {
  toastQueue = [];
  toastShowing = false;
  window.clearTimeout(toastTimer);
  toastEl.hidden = true;
}

function bump(el: HTMLElement): void {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
  window.setTimeout(() => el.classList.remove('bump'), 320);
}

function vibrate(ms: number): void {
  try {
    if (navigator.userActivation?.isActive) navigator.vibrate(ms);
  } catch {}
}

function showTrainWarning(): void {
  trainWarningEl.hidden = false;
  window.clearTimeout(trainWarningTimer);
  trainWarningTimer = window.setTimeout(() => {
    trainWarningEl.hidden = true;
  }, 2300);
}

function hideTrainWarning(): void {
  window.clearTimeout(trainWarningTimer);
  trainWarningEl.hidden = true;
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

function updateBootProgress(loaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  bootProgressFillEl.style.width = `${percent}%`;
  bootProgressEl.setAttribute('aria-valuenow', String(percent));
  playBtn.textContent = total > 0 ? `正在载入角色 ${loaded} / ${total}…` : '正在准备角色…';
}

function updateMenuUI(): void {
  menuCoinsEl.textContent = format(save.coins);
  menuBestEl.textContent = format(save.best);
  menuRosterEl.textContent = `${save.unlocked.length} / ${CHARACTERS.length}`;
  const character = CHARACTER_BY_ID.get(save.character) ?? CHARACTERS[0];
  menuCharNameEl.textContent = character.name;
  menuCharLineEl.textContent = character.line;
  if (stage && templates[character.id] && stage.charId !== character.id) {
    setStageCharacter(stage, templates, character.id);
  }
}

/* ------------------------------------------------------------------ focus / modal */

function focusable(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((element) => !element.closest('[hidden]'));
}

function modalElement(which: Modal): HTMLElement {
  return which === 'shop' ? shopEl : which === 'records' ? recordsEl : tutorialEl;
}

function openModal(which: Modal, focusTarget?: HTMLElement): void {
  if (activeModal === which) return;
  modalReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  activeModal = which;
  shopEl.hidden = which !== 'shop';
  recordsEl.hidden = which !== 'records';
  tutorialEl.hidden = which !== 'tutorial';
  menuEl.setAttribute('inert', '');
  const target = focusTarget ?? focusable(modalElement(which))[0] ?? null;
  window.setTimeout(() => target?.focus(), 30);
}

function closeModal(restoreFocus = true): void {
  if (!activeModal) return;
  const previous = modalReturnFocus;
  activeModal = null;
  shopEl.hidden = true;
  recordsEl.hidden = true;
  tutorialEl.hidden = true;
  menuEl.removeAttribute('inert');
  modalReturnFocus = null;
  if (restoreFocus) {
    const fallback = state === 'menu' ? playBtn : null;
    const target = previous && previous.isConnected && !previous.closest('[hidden]') ? previous : fallback;
    window.setTimeout(() => target?.focus(), 30);
  }
}

function activeOverlay(): HTMLElement | null {
  if (activeModal) return modalElement(activeModal);
  if (state === 'paused') return pauseEl;
  if (state === 'over') return overEl;
  if (state === 'error') return bootErrorEl;
  return null;
}

function trapTab(event: KeyboardEvent): boolean {
  const overlay = activeOverlay();
  if (!overlay) return false;
  const items = focusable(overlay);
  if (items.length === 0) return false;
  const active = document.activeElement as HTMLElement | null;
  const index = active ? items.indexOf(active) : -1;
  if (event.shiftKey) {
    if (index <= 0) {
      event.preventDefault();
      items[items.length - 1].focus();
      return true;
    }
  } else if (index === -1 || index === items.length - 1) {
    event.preventDefault();
    items[0].focus();
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ menus */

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

    const thumb = document.createElement('div');
    thumb.className = 'shop-thumb';
    const image = document.createElement('img');
    image.alt = character.name;
    image.src = thumbs[character.id] ?? '';
    thumb.appendChild(image);
    if (!unlocked) {
      const lock = document.createElement('span');
      lock.className = 'thumb-lock';
      lock.textContent = '待解锁';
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
          persistSave(save);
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
      persistSave(save);
      sfx.buy();
      updateMenuUI();
      renderShop();
      if (allCharactersUnlocked(save)) toast('全部角色已解锁！');
      else toast(`解锁 ${character.name}！`);
    });

    shopGridEl.appendChild(card);
  }
}

function renderRecords(): void {
  const stats = [
    ['最高纪录', save.best],
    ['跳跃局数', save.runs],
    ['累计格数', save.totalRows],
    ['累计金币', save.totalCoins],
  ];
  recordsStatsEl.innerHTML = stats
    .map(([label, value]) => `<div><span>${label}</span><b>${format(value as number)}</b></div>`)
    .join('');
  scoreListEl.innerHTML = '';
  if (save.topScores.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = '还没有纪录，去跑第一局吧。';
    scoreListEl.appendChild(empty);
    return;
  }
  save.topScores.forEach((score) => {
    const item = document.createElement('li');
    const value = document.createElement('b');
    value.textContent = `${format(score)} 格`;
    item.appendChild(value);
    scoreListEl.appendChild(item);
  });
}

function openShop(): void {
  if (state !== 'menu') return;
  sfx.ensure();
  sfx.ui();
  renderShop();
  openModal('shop', shopCloseBtn);
}

function openRecords(): void {
  if (state !== 'menu') return;
  sfx.ensure();
  sfx.ui();
  renderRecords();
  openModal('records', recordsCloseBtn);
}

function showTutorial(welcome: boolean): void {
  welcomeNoteEl.innerHTML = `新人礼物：<b>${WELCOME_COINS} 金币</b> 已经放进金币钱包。`;
  welcomeNoteEl.hidden = !welcome;
  tutorialStartBtn.textContent = state === 'menu' ? '开始过马路' : '知道了';
  openModal('tutorial', tutorialStartBtn);
}

function closeTutorial(): void {
  markTutorialSeen();
  closeModal(true);
}

/* ------------------------------------------------------------------ state + game flow */

function setState(next: GameState): void {
  state = next;
  document.body.className = `state-${next}`;
  menuEl.hidden = !(next === 'menu' || next === 'loading');
  pauseEl.hidden = next !== 'paused';
  overEl.hidden = next !== 'over';
  bootErrorEl.hidden = next !== 'error';
  if (next !== 'menu' && next !== 'loading') {
    shopEl.hidden = true;
    recordsEl.hidden = true;
    tutorialEl.hidden = true;
    activeModal = null;
    menuEl.removeAttribute('inert');
  }
  if (next === 'paused') window.setTimeout(() => resumeBtn.focus(), 60);
  if (next === 'over') window.setTimeout(() => againBtn.focus(), 60);
  if (next === 'error') window.setTimeout(() => reloadBtn.focus(), 60);
}

function setVisibleGameplay(visible: boolean): void {
  if (world) world.setVisible(visible);
  if (player) player.root.visible = visible;
  if (stage) stage.group.visible = !visible;
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
  hideTrainWarning();
  if (!visible) particles?.clear();
}

function enterMenu(): void {
  cancelCharge();
  sfx.stopAmbient();
  closeModal(false);
  setVisibleGameplay(false);
  setState('menu');
  updateMenuUI();
  window.setTimeout(() => playBtn.focus(), 60);
}

function snapCamera(): void {
  if (!player) return;
  camera.position.set(
    player.x + CAMERA_SIN * CAMERA_BACK,
    CAMERA_HEIGHT,
    player.root.position.z + CAMERA_COS * CAMERA_BACK,
  );
  camera.lookAt(
    player.x - CAMERA_SIN * CAMERA_LOOK_AHEAD,
    CAMERA_TARGET_Y,
    player.root.position.z - CAMERA_COS * CAMERA_LOOK_AHEAD,
  );
}

function startRun(): void {
  if (!world || !player || state === 'loading' || state === 'error' || activeModal === 'shop' || activeModal === 'records') return;
  if (activeModal === 'tutorial') closeTutorial();
  if (state === 'paused') bankRunCoins();
  clearToasts();
  cancelCharge();
  sfx.ensure();
  sfx.start();
  sfx.startAmbient();
  player.setCharacter(templates[save.character]);
  player.reducedMotion = reducedMotion;
  player.reset();
  recordRow = save.best > 0 ? save.best + 1 : 0;
  world.setRecordRow(recordRow);
  world.reset();
  setVisibleGameplay(true);
  furthestRow = 0;
  idleTime = 0;
  runCoins = 0;
  lastRunCoins = 0;
  deathTimer = 0;
  shake = 0;
  milestone = 25;
  nextCoinMilestone = 10;
  lastThemeIndex = 0;
  recordPassed = false;
  recordCelebrated = false;
  lastScore = -1;
  lastCoins = -1;
  lastBest = -1;
  setState('playing');
  updateHud(true);
  snapCamera();
  particles?.clear();
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
  hideTrainWarning();
  window.setTimeout(() => canvas.focus(), 30);
}

function bankRunCoins(): void {
  if (runCoins > 0) {
    save.coins += runCoins;
    save.totalCoins += runCoins;
    runCoins = 0;
    persistSave(save);
  }
}

function dustColors(themeId: string): number[] {
  switch (themeId) {
    case 'snow':
      return [0xf4fbfd, 0xd7e8ee, 0xffffff];
    case 'desert':
      return [0xe3c47a, 0xc4a058, 0xf0d99e];
    case 'autumn':
      return [0xc2a857, 0x8f5d2f, 0xe0b865];
    case 'city':
      return [0x9aa89b, 0x768273, 0xc3c9c0];
    default:
      return [0xd9c69a, 0xc1ab7c, 0xf2e7c7];
  }
}

function transitionDeath(cause: 'car' | 'train' | 'water' | 'eagle'): void {
  if (state !== 'playing' || !player) return;
  cancelCharge();
  sfx.stopAmbient();
  if (!player.dead) player.die(cause);
  setState('dying');
  deathTimer = 0;
  eagleWarningEl.hidden = true;
  hideTrainWarning();
  const px = player.root.position.x;
  const py = Math.max(0, player.y);
  const pz = player.root.position.z;
  if (cause === 'car' || cause === 'train') {
    shake = reducedMotion ? 0 : 1;
    sfx.crash();
    particles?.dust(px, py + 0.1, pz, reducedMotion ? 4 : 10, [0x9a9a92, 0xd9c69a, 0x6c6c66]);
    particles?.confetti(px, py + 0.4, pz, reducedMotion ? 8 : 18);
  } else if (cause === 'water') {
    sfx.splash();
    particles?.splash(px, py, pz);
  } else {
    sfx.eagle();
    particles?.feathers(px, py + 0.4, pz);
    shake = reducedMotion ? 0 : 0.35;
  }
  if (eagleGroup && cause === 'eagle') eagleGroup.visible = true;
}

function showGameOver(): void {
  if (state === 'over') return;
  const score = furthestRow;
  const coins = runCoins;
  const isRecord = score > save.best;
  save.coins += coins;
  recordRun(save, score, coins);
  persistSave(save);
  lastRunCoins = coins;
  runCoins = 0;
  finalScoreEl.textContent = format(score);
  finalRowsEl.textContent = format(score);
  finalCoinsEl.textContent = `+${format(lastRunCoins)}`;
  finalBestEl.textContent = format(save.best);
  newRecordEl.hidden = !isRecord;
  const labels: Record<string, string> = {
    car: '被车撞飞了',
    train: '被火车撞飞了',
    water: '掉进河里了',
    eagle: '被老鹰叼走了',
  };
  overEyebrow.innerHTML = `<span class="dot"></span> ${labels[player?.deathCause ?? 'car']}`;
  if (eagleGroup) eagleGroup.visible = false;
  eagleWarningEl.hidden = true;
  hideTrainWarning();
  sfx.stopAmbient();
  setState('over');
  updateHud(true);
  if (isRecord && !recordCelebrated) sfx.record();
}

function pauseRun(): void {
  if (state !== 'playing') return;
  cancelCharge();
  sfx.stopAmbient();
  setState('paused');
  eagleWarningEl.hidden = true;
  hideTrainWarning();
  updateHud(true);
}

function resumeRun(): void {
  if (state !== 'paused') return;
  setState('playing');
  sfx.startAmbient();
  window.setTimeout(() => canvas.focus(), 30);
}

function exitToHub(): void {
  cancelCharge();
  sfx.stopAmbient();
  if (runCoins > 0 && (state === 'paused' || state === 'playing')) {
    save.coins += runCoins;
    save.totalCoins += runCoins;
    persistSave(save);
    runCoins = 0;
  }
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'lowpoly:exit', game: 'crossy-road' }, '*');
    return;
  }
  if (history.length > 1) history.back();
  else window.location.reload();
}

/* ------------------------------------------------------------------ charge + input */

function hop(dx: number, dz: number, chargePower = 0): void {
  if (state !== 'playing' || !player || !world) return;
  const result = player.tryMove(dx, dz, world);
  if (result === 'moved') sfx.characterHop(save.character, chargePower);
  else if (result === 'blocked') sfx.bump();
}

function updateChargeDirection(dir: MoveDirection): void {
  const meta = directionMeta(dir);
  chargeArrowEl.textContent = meta.arrow;
  chargeLabelEl.textContent = meta.label;
  player?.setChargeDirection(dir.dx, dir.dz);
}

function beginCharge(event?: PointerEvent): void {
  if (state !== 'playing' || charge || !player) return;
  charge = {
    source: event ? 'pointer' : 'keyboard',
    pointerId: event?.pointerId ?? -1,
    startX: event?.clientX ?? window.innerWidth / 2,
    startY: event?.clientY ?? window.innerHeight / 2,
    startedAt: performance.now(),
    amount: 0,
    dir: { dx: 0, dz: 1 },
  };
  chargeFullPlayed = false;
  player.beginCharge();
  updateChargeDirection(charge.dir);
  chargeOrbEl.style.setProperty('--charge', '0%');
  chargeHudEl.classList.remove('is-full');
  chargeHudEl.hidden = false;
  sfx.chargeStart();
  if (event) {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {}
  }
}

function updateCharge(): void {
  if (!charge) return;
  charge.amount = Math.min(1, (performance.now() - charge.startedAt) / 520);
  player?.setCharge(charge.amount);
  chargeOrbEl.style.setProperty('--charge', `${Math.round(charge.amount * 100)}%`);
  const full = charge.amount >= 0.999;
  chargeHudEl.classList.toggle('is-full', full);
  if (full && !chargeFullPlayed) {
    chargeFullPlayed = true;
    sfx.chargeFull();
    vibrate(12);
  }
}

function finishCharge(commit: boolean): void {
  if (!charge) return;
  const { dir, amount } = charge;
  charge = null;
  player?.endCharge();
  chargeHudEl.hidden = true;
  chargeHudEl.classList.remove('is-full');
  if (!commit || state !== 'playing') return;
  if (amount > 0.85 && !reducedMotion) shake = Math.max(shake, 0.08);
  if (amount > 0.9) {
    particles?.dust(player ? player.root.position.x : 0, player ? player.y + 0.02 : 0.02, player ? player.root.position.z : 0, 9, [0xffe28a, 0xffd447, 0xd9c69a]);
    vibrate(16);
  }
  hop(dir.dx, dir.dz, amount);
}

function cancelCharge(): void {
  finishCharge(false);
}

canvas.addEventListener('pointerdown', (event) => {
  if (state !== 'playing') return;
  event.preventDefault();
  beginCharge(event);
});

canvas.addEventListener('pointermove', (event) => {
  if (!charge || charge.source !== 'pointer' || event.pointerId !== charge.pointerId) return;
  const dir = directionForDrag(event.clientX - charge.startX, event.clientY - charge.startY);
  charge.dir = dir;
  updateChargeDirection(dir);
});

canvas.addEventListener('pointerup', (event) => {
  if (!charge || charge.source !== 'pointer' || event.pointerId !== charge.pointerId) return;
  const dir = directionForDrag(event.clientX - charge.startX, event.clientY - charge.startY);
  charge.dir = dir;
  updateChargeDirection(dir);
  finishCharge(true);
});

canvas.addEventListener('pointercancel', (event) => {
  if (!charge || charge.source !== 'pointer' || event.pointerId !== charge.pointerId) return;
  cancelCharge();
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());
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

window.addEventListener('keydown', (event) => {
  const code = event.code;
  const handled = [
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS',
    'Space', 'Enter', 'KeyP', 'Escape', 'KeyR', 'KeyM',
  ].includes(code);
  if (handled) event.preventDefault();
  if (event.key === 'Tab' && trapTab(event)) return;

  if (code === 'KeyM') {
    sfx.toggle();
    updateSoundButton();
    return;
  }

  if (event.repeat) return;

  if (activeModal) {
    if (code === 'Escape') {
      if (activeModal === 'tutorial') closeTutorial();
      else closeModal(true);
    }
    return;
  }

  if (code === 'Escape') {
    if (state === 'playing') pauseRun();
    else if (state === 'paused') resumeRun();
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
      startRun();
      return;
    }
    if (state === 'paused') {
      resumeRun();
      return;
    }
    if (state === 'playing' && code === 'Space') {
      beginCharge();
      return;
    }
  }

  if (code === 'KeyR') {
    if (state === 'over') startRun();
    else if (state === 'paused') startRun();
    return;
  }

  if (state !== 'playing') return;

  // While Space is held, direction keys choose the release direction instead
  // of hopping immediately, mirroring a mouse drag during charge.
  if (charge?.source === 'keyboard') {
    let dir: MoveDirection | null = null;
    if (code === 'ArrowUp' || code === 'KeyW') dir = { dx: 0, dz: 1 };
    else if (code === 'ArrowDown' || code === 'KeyS') dir = { dx: 0, dz: -1 };
    else if (code === 'ArrowLeft' || code === 'KeyA') dir = { dx: -1, dz: 0 };
    else if (code === 'ArrowRight' || code === 'KeyD') dir = { dx: 1, dz: 0 };
    if (dir) {
      charge.dir = dir;
      updateChargeDirection(dir);
      return;
    }
  }

  if (code === 'ArrowUp' || code === 'KeyW') hop(0, 1);
  else if (code === 'ArrowDown' || code === 'KeyS') hop(0, -1);
  else if (code === 'ArrowLeft' || code === 'KeyA') hop(-1, 0);
  else if (code === 'ArrowRight' || code === 'KeyD') hop(1, 0);
});

window.addEventListener('keyup', (event) => {
  if (event.code !== 'Space') return;
  if (state === 'playing' && charge?.source === 'keyboard') {
    event.preventDefault();
    finishCharge(true);
  }
});

/* ------------------------------------------------------------------ ui wiring */

playBtn.addEventListener('click', startRun);
shopBtn.addEventListener('click', openShop);
recordsBtn.addEventListener('click', openRecords);
helpBtn.addEventListener('click', () => {
  if (state !== 'menu') return;
  showTutorial(false);
});
shopCloseBtn.addEventListener('click', () => closeModal(true));
recordsCloseBtn.addEventListener('click', () => closeModal(true));
tutorialStartBtn.addEventListener('click', () => {
  markTutorialSeen();
  closeModal(false);
  startRun();
});
tutorialCloseBtn.addEventListener('click', closeTutorial);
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
againBtn.addEventListener('click', startRun);
overMenuBtn.addEventListener('click', enterMenu);
reloadBtn.addEventListener('click', () => window.location.reload());
bootExitBtn.addEventListener('click', exitToHub);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state === 'playing') pauseRun();
});

window.addEventListener('pagehide', () => {
  if (state === 'playing' || state === 'paused') {
    cancelCharge();
    sfx.stopAmbient();
    bankRunCoins();
  }
});

/* ------------------------------------------------------------------ camera + eagle */

function updateGameCamera(dt: number): void {
  if (!player) return;
  const px = player.root.position.x;
  const pz = player.root.position.z;
  const follow = 1 - Math.exp(-dt * 6.5);
  camera.position.x += (px + CAMERA_SIN * CAMERA_BACK - camera.position.x) * follow;
  camera.position.z += (pz + CAMERA_COS * CAMERA_BACK - camera.position.z) * follow;
  camera.position.y += (CAMERA_HEIGHT - camera.position.y) * follow;
  if (shake > 0 && !reducedMotion) {
    shake = Math.max(0, shake - dt * 3.2);
    camera.position.x += (Math.random() - 0.5) * shake * 0.36;
    camera.position.y += (Math.random() - 0.5) * shake * 0.20;
  } else {
    shake = 0;
  }
  camera.lookAt(px - CAMERA_SIN * CAMERA_LOOK_AHEAD, CAMERA_TARGET_Y, pz - CAMERA_COS * CAMERA_LOOK_AHEAD);
  updateSunFocus(px, pz - 2);
}

function updateMenuCamera(dt: number): void {
  menuTime += dt;
  const angle = Math.sin(menuTime * 0.23) * 0.42;
  camera.position.set(Math.sin(angle) * 5.4 - 0.35, 3.15, Math.cos(angle) * 5.4);
  camera.lookAt(-0.9, 1.15, 0);
  updateSunFocus(0, 0);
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

function updateEagle(): void {
  if (!eagleGroup || !player) return;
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
  if (state === 'menu' || state === 'loading' || state === 'error') return 1;
  return (Math.floor(furthestRow / 55) + 1) % SKY_PALETTES.length;
}

function frame(): void {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state === 'loading' || state === 'error') {
    sky.setPalette(SKY_PALETTES[1]);
    sky.update(dt, camera);
    applyLighting(scene, hemi, sun, SKY_PALETTES[1], dt);
    renderer.render(scene, camera);
    return;
  }

  const palette = SKY_PALETTES[paletteIndex()];
  sky.setPalette(palette);
  sky.update(dt, camera);
  applyLighting(scene, hemi, sun, palette, dt);

  if (state === 'menu') {
    updateMenuCamera(dt);
    particles?.update(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'playing' || state === 'dying') {
    if (!world || !player) return;
    if (state === 'playing') {
      world.ensureRows(player.row);
      updateCharge();
    }
    world.update(dt);
    player.update(dt, world);

    for (const event of player.takeEvents()) {
      const colors = dustColors(themeForRow(event.type === 'jump' ? player.row : player.row).id);
      particles?.dust(event.x, event.y + 0.02, event.z, event.type === 'jump' ? 3 : 7, colors);
    }
    particles?.update(dt);

    if (state === 'playing') {
      if (player.row > furthestRow) {
        furthestRow = player.row;
        idleTime = 0;

        if (furthestRow >= milestone) {
          toast(`${milestone} 格！`);
          milestone += 25;
        }
        while (furthestRow >= nextCoinMilestone) {
          nextCoinMilestone += 10;
          runCoins += 1;
          bump(coinPillEl);
          sfx.milestone();
          particles?.sparkle(player.root.position.x, player.root.position.y + 0.55, player.root.position.z, 6);
        }

        const themeIndex = themeIndexForRow(furthestRow);
        if (themeIndex !== lastThemeIndex) {
          lastThemeIndex = themeIndex;
          toast(`进入 ${THEMES[themeIndex].name}`);
          sfx.theme();
        }

        if (recordRow > 0 && !recordPassed && furthestRow >= recordRow) {
          recordPassed = true;
          recordCelebrated = true;
          toast('打破最高纪录！');
          sfx.record();
          const scorePill = scoreEl.closest('.hud-pill') as HTMLElement | null;
          if (scorePill) bump(scorePill);
          particles?.confetti(
            player.root.position.x,
            player.root.position.y + 0.4,
            player.root.position.z,
            reducedMotion ? 12 : 34,
          );
        }
        updateHud();
      } else {
        idleTime += dt;
      }

      if (!player.dead) {
        const picked = world.pickCoins(player.row, player.x);
        if (picked > 0) {
          runCoins += picked;
          sfx.coin();
          bump(coinPillEl);
          particles?.sparkle(player.root.position.x, player.root.position.y + 0.5, player.root.position.z, 8);
          updateHud();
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

      for (const event of world.consumeTrainEvents()) {
        const distance = Math.abs(event.row - player.row);
        if (event.kind === 'warn') {
          if (distance <= 7) {
            sfx.bell();
            showTrainWarning();
          }
        } else if (distance <= 6) {
          sfx.trainRumble();
          if (!reducedMotion) shake = Math.max(shake, 0.4);
        }
      }

      trainSteamCooldown -= dt;
      if (trainSteamCooldown <= 0 && particles) {
        for (const row of world.rows.values()) {
          if (row.type !== 'rail' || row.train?.state !== 'pass') continue;
          if (Math.abs(row.index - player.row) > 5) continue;
          particles.steam(row.train.mesh.position.x, 1.35, row.z);
          trainSteamCooldown = 0.11;
          break;
        }
      }

      eagleWarningEl.hidden = debugNoEagle || !(state === 'playing' && idleTime > EAGLE_WARN);
      updateHud();
    } else {
      deathTimer += dt;
      if (deathTimer > 1.25) {
        showGameOver();
      }
    }

    updateEagle();
    updateGameCamera(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'paused') {
    particles?.update(dt);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'over') {
    if (world) world.update(dt * 0.2);
    particles?.update(dt);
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

function showBootError(error: unknown): void {
  console.error('crossy-road failed to load', error);
  setState('error');
  bootErrorEl.hidden = false;
  playBtn.textContent = '角色载入失败';
  playBtn.disabled = true;
  bootProgressEl.hidden = true;
}

async function boot(): Promise<void> {
  if (bootStarted) return;
  bootStarted = true;
  setState('loading');
  updateBootProgress(0, 10);
  bootProgressEl.hidden = false;
  try {
    const assets: GameAssets = await loadGameAssets((loaded, total) => updateBootProgress(loaded, total));
    templates = assets.characters;
    coinTemplate = assets.coin;
    eagleTemplate = assets.eagle;
    thumbs = buildCharacterThumbnails(renderer, templates);

    stage = createStage(scene, coinTemplate);
    world = new World(coinTemplate);
    world.setVisible(false);
    scene.add(world.group);

    player = new Player(scene, templates[save.character] ?? templates.chicken);
    player.root.visible = false;
    player.reducedMotion = reducedMotion;

    particles = new Particles(scene);
    eagleGroup = new THREE.Group();
    const eagleModel = new THREE.Group();
    const eagleClone = eagleTemplate.clone(true);
    eagleClone.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    eagleModel.add(eagleClone);
    eagleModel.scale.setScalar(0.95);
    eagleGroup.add(eagleModel);
    eagleGroup.visible = false;
    scene.add(eagleGroup);

    playBtn.disabled = false;
    playBtn.textContent = '开始过马路';
    bootProgressEl.hidden = true;
    updateSoundButton();
    updateHud(true);
    enterMenu();

    const params = new URLSearchParams(location.search);
    if (params.get('hud') === '0') $('hud').style.display = 'none';

    if (params.get('autostart') === '1') {
      startRun();
    } else if (!tutorialSeen()) {
      showTutorial(isNewPlayer);
    }
  } catch (error) {
    showBootError(error);
  }
}

function cover(width = 1600, height = 900): string {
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
}

canvas.tabIndex = 0;
window.addEventListener('resize', fit);
fit();
boot();
requestAnimationFrame(frame);

/* ------------------------------------------------------------------ debug handle */

(window as any).__crossy = {
  get world() { return world; },
  get player() { return player; },
  get particles() { return particles; },
  get state() { return state; },
  get save() { return save; },
  get furthestRow() { return furthestRow; },
  get idle() { return idleTime; },
  get renderer() { return renderer; },
  get camera() { return camera; },
  start: startRun,
  pause: pauseRun,
  setIdle: (value: number) => { idleTime = value; },
  noEagle: (value: boolean) => { debugNoEagle = value; },
  teleport: (row: number, x = 0) => {
    if (!player) return;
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
    persistSave(save);
    updateMenuUI();
  },
  cover,
};
