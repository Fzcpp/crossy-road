import { Sfx } from './audio';
import { CHARACTERS } from './config';

const sfx = new Sfx();
sfx.enabled = true;

const VOLUME_KEY = 'crossy-road-soundtest-volume';
const chargeInput = document.getElementById('charge') as HTMLInputElement;
const chargeValue = document.getElementById('charge-value') as HTMLElement;
const volumeInput = document.getElementById('volume') as HTMLInputElement;
const volumeValue = document.getElementById('volume-value') as HTMLElement;
const muteButton = document.getElementById('mute') as HTMLButtonElement;
const ambientButton = document.getElementById('ambient') as HTMLButtonElement;
const audioStatus = document.getElementById('audio-status') as HTMLElement;
const nowPlaying = document.getElementById('now-playing') as HTMLElement;
const repeatButton = document.getElementById('repeat') as HTMLButtonElement;

let lastAction: (() => void) | null = null;
let ambientOn = false;
let statusTimer = 0;

interface SoundDef {
  name: string;
  note: string;
  play: () => void;
}

const soundGroups: Array<{ title: string; subtitle: string; container: string; sounds: SoundDef[] }> = [
  {
    title: '移动与蓄力',
    subtitle: '点按前先看看这些短促反馈',
    container: 'motion-grid',
    sounds: [
      { name: '蓄力开始', note: '按住画面时', play: () => sfx.chargeStart() },
      { name: '蓄力满格', note: '蓄力圈填满时', play: () => sfx.chargeFull() },
      { name: '撞到障碍', note: '树、石头挡路', play: () => sfx.bump() },
      { name: '跳跃基础音', note: '角色声线之外的底音', play: () => sfx.hop(chargeInput.valueAsNumber / 100) },
    ],
  },
  {
    title: '世界与奖励',
    subtitle: '金币、纪录和火车',
    container: 'world-grid',
    sounds: [
      { name: '金币', note: '拾取一枚金币', play: () => sfx.coin() },
      { name: '里程碑', note: '每 10 格奖励', play: () => sfx.milestone() },
      { name: '地貌切换', note: '进入新地貌', play: () => sfx.theme() },
      { name: '新纪录', note: '越过纪录门', play: () => sfx.record() },
      { name: '火车预警铃', note: '附近火车即将通过', play: () => sfx.bell() },
      { name: '火车轰鸣', note: '火车从身边驶过', play: () => sfx.trainRumble() },
    ],
  },
  {
    title: '失败',
    subtitle: '每一种结束都有自己的声音',
    container: 'fail-grid',
    sounds: [
      { name: '落水', note: '掉进河里', play: () => sfx.splash() },
      { name: '车祸 / 撞击', note: '被汽车或火车撞到', play: () => sfx.crash() },
      { name: '老鹰抓走', note: '站在原地太久', play: () => sfx.eagle() },
    ],
  },
  {
    title: '界面与商店',
    subtitle: '菜单和角色收藏',
    container: 'ui-grid',
    sounds: [
      { name: '界面点击', note: '菜单 / 弹层操作', play: () => sfx.ui() },
      { name: '开局提示', note: '开始一局时', play: () => sfx.start() },
      { name: '购买成功', note: '解锁角色', play: () => sfx.buy() },
      { name: '金币不足', note: '买不起角色', play: () => sfx.deny() },
    ],
  },
];

function setStatus(text: string): void {
  nowPlaying.textContent = text;
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    audioStatus.textContent = `音频引擎：${sfx.audioState === 'running' ? '运行中' : sfx.audioState}`;
  }, 1200);
  audioStatus.textContent = `正在试听：${text}`;
}

function play(name: string, action: () => void): void {
  sfx.ensure();
  lastAction = action;
  action();
  setStatus(name);
}

function makeSoundCard(def: SoundDef): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-card';
  const icon = document.createElement('span');
  icon.className = 'sound-icon';
  icon.textContent = '♪';
  const copy = document.createElement('span');
  copy.className = 'sound-copy';
  const name = document.createElement('b');
  name.textContent = def.name;
  const note = document.createElement('small');
  note.textContent = def.note;
  copy.append(name, note);
  button.append(icon, copy);
  button.addEventListener('click', () => {
    play(def.name, def.play);
    button.classList.remove('is-playing');
    void button.offsetWidth;
    button.classList.add('is-playing');
    window.setTimeout(() => button.classList.remove('is-playing'), 420);
  });
  return button;
}

for (const group of soundGroups) {
  const container = document.getElementById(group.container);
  if (!container) continue;
  for (const sound of group.sounds) container.appendChild(makeSoundCard(sound));
}

const characterGrid = document.getElementById('character-grid') as HTMLElement;
for (const character of CHARACTERS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'character-card';
  button.style.setProperty('--character-accent', character.color);
  const dot = document.createElement('span');
  dot.className = 'character-dot';
  const copy = document.createElement('span');
  copy.className = 'character-copy';
  const name = document.createElement('b');
  name.textContent = character.name;
  const note = document.createElement('small');
  note.textContent = character.line;
  copy.append(name, note);
  button.append(dot, copy);
  button.addEventListener('click', () => {
    const charged = chargeInput.valueAsNumber / 100;
    play(`${character.name} · 蓄力 ${Math.round(charged * 100)}%`, () => sfx.characterHop(character.id, charged));
    button.classList.remove('is-playing');
    void button.offsetWidth;
    button.classList.add('is-playing');
    window.setTimeout(() => button.classList.remove('is-playing'), 420);
  });
  characterGrid.appendChild(button);
}

function updateCharge(): void {
  chargeValue.textContent = `${chargeInput.value}%`;
}

function updateVolume(): void {
  const volume = volumeInput.valueAsNumber / 100;
  sfx.setVolume(volume);
  volumeValue.textContent = `${volumeInput.value}%`;
  try {
    localStorage.setItem(VOLUME_KEY, String(volumeInput.value));
  } catch {}
}

function updateMute(): void {
  muteButton.textContent = sfx.enabled ? '静音' : '取消静音';
  muteButton.classList.toggle('is-off', !sfx.enabled);
  ambientButton.disabled = !sfx.enabled;
}

function toggleAmbient(): void {
  ambientOn = !ambientOn;
  if (ambientOn) {
    sfx.startAmbient();
    ambientButton.textContent = '关闭环境风声';
    setStatus('环境风声');
  } else {
    sfx.stopAmbient();
    ambientButton.textContent = '开启环境风声';
    audioStatus.textContent = '环境风声已关闭';
  }
  ambientButton.classList.toggle('is-off', !ambientOn);
}

chargeInput.addEventListener('input', updateCharge);
volumeInput.addEventListener('input', updateVolume);
muteButton.addEventListener('click', () => {
  sfx.toggle();
  updateMute();
  if (!sfx.enabled && ambientOn) {
    ambientOn = false;
    ambientButton.textContent = '开启环境风声';
    ambientButton.classList.add('is-off');
  }
});
ambientButton.addEventListener('click', toggleAmbient);
repeatButton.addEventListener('click', () => {
  if (lastAction) {
    sfx.ensure();
    lastAction();
    setStatus('重播上一个声音');
  }
});

try {
  const raw = localStorage.getItem(VOLUME_KEY);
  if (raw !== null) {
    const stored = Number(raw);
    if (Number.isFinite(stored) && stored >= 0 && stored <= 100) volumeInput.value = String(stored);
  }
} catch {}
updateCharge();
updateVolume();
updateMute();
ambientButton.classList.add('is-off');
audioStatus.textContent = '音频引擎：点击任意声音开始';

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') {
    sfx.toggle();
    updateMute();
  }
});

(window as any).__soundTest = { sfx };
