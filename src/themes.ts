export type ThemeKind = 'meadow' | 'autumn' | 'city' | 'snow' | 'desert';

export interface Theme {
  id: ThemeKind;
  name: string;
  subtitle: string;
  accent: number;
  grass: number[];
  dirt: number;
  road: number;
  railBed: number;
  water: number;
  tree: number[];
  trunk: number;
  bush: number;
  flower: number[];
  rock: number;
  treeVariant: 'round' | 'pine' | 'cactus';
  treeChance: number;
  rockChance: number;
  bushChance: number;
  flowerChance: number;
  lampChance: number;
}

export const THEME_LENGTH = 70;

export const THEMES: Theme[] = [
  {
    id: 'meadow',
    name: '青草平原',
    subtitle: '最经典的一条路',
    accent: 0x7ac74f,
    grass: [0x7ac74f, 0x75c14b, 0x82d05a, 0x70bd47],
    dirt: 0x7a5a35,
    road: 0x3d424c,
    railBed: 0x5b544a,
    water: 0xffffff,
    tree: [0x3f9d3a, 0x4caf46, 0x358c34, 0x58b74d],
    trunk: 0x8a5a33,
    bush: 0x45a23d,
    flower: [0xffd34a, 0xff7a9a, 0xffffff, 0xff9b3d, 0xb28cff],
    rock: 0x9a9a92,
    treeVariant: 'round',
    treeChance: 0.072,
    rockChance: 0.046,
    bushChance: 0.072,
    flowerChance: 0.11,
    lampChance: 0,
  },
  {
    id: 'autumn',
    name: '秋日林地',
    subtitle: '落叶和橘色树冠',
    accent: 0xd9772c,
    grass: [0xb49a4e, 0xac9247, 0xc2a857, 0xa2873f],
    dirt: 0x76552f,
    road: 0x403d3c,
    railBed: 0x5c534a,
    water: 0xd8f0ff,
    tree: [0xd9772c, 0xc45b2a, 0xe18d34, 0xb94e25],
    trunk: 0x7d4c2c,
    bush: 0x9b7a36,
    flower: [0xffb347, 0xff7a4d, 0xffe0a3, 0xd98a5a, 0xffcf5a],
    rock: 0x9a9488,
    treeVariant: 'round',
    treeChance: 0.075,
    rockChance: 0.042,
    bushChance: 0.06,
    flowerChance: 0.12,
    lampChance: 0,
  },
  {
    id: 'city',
    name: '霓虹城区',
    subtitle: '路灯、花坛和晚高峰',
    accent: 0x69d2ff,
    grass: [0x7da95a, 0x769f53, 0x84b361, 0x718f4e],
    dirt: 0x6b6155,
    road: 0x343943,
    railBed: 0x55504a,
    water: 0xbfe6f2,
    tree: [0x2f7a45, 0x3f8f50, 0x286b3d, 0x4b9a5c],
    trunk: 0x6f4f32,
    bush: 0x3c8a4b,
    flower: [0xffd447, 0xff77c8, 0xf4f0ff, 0x7fd7ff, 0xff8f4d],
    rock: 0x8d948f,
    treeVariant: 'round',
    treeChance: 0.052,
    rockChance: 0.05,
    bushChance: 0.085,
    flowerChance: 0.075,
    lampChance: 0.55,
  },
  {
    id: 'snow',
    name: '静默雪原',
    subtitle: '小心结冰的河面',
    accent: 0xcbeeff,
    grass: [0xe9f2f4, 0xddebf0, 0xf3f8f9, 0xd6e6ec],
    dirt: 0x8298a2,
    road: 0x3b4149,
    railBed: 0x5e6569,
    water: 0xd6f5ff,
    tree: [0x2f6e57, 0x3a7f63, 0x285f4b, 0x438d6e],
    trunk: 0x6b5340,
    bush: 0xa9c7c0,
    flower: [0xc4f0ff, 0xf7fbff, 0xa9d8ff, 0xe4c5ff, 0xfff1b8],
    rock: 0xc7d7dd,
    treeVariant: 'pine',
    treeChance: 0.085,
    rockChance: 0.055,
    bushChance: 0.04,
    flowerChance: 0.055,
    lampChance: 0.08,
  },
  {
    id: 'desert',
    name: '沙海绿洲',
    subtitle: '仙人掌也会过马路',
    accent: 0xf4c46a,
    grass: [0xe3c47a, 0xd9b96b, 0xecd08a, 0xd1b164],
    dirt: 0xa88349,
    road: 0x46413a,
    railBed: 0x64584a,
    water: 0x9fe6ff,
    tree: [0x4f9d45, 0x5cab52, 0x3f8a3c, 0x68b85e],
    trunk: 0x8b6a3c,
    bush: 0x9b8a4b,
    flower: [0xffd447, 0xff9b3d, 0xffe8a8, 0xff7a5a, 0xf5f0d0],
    rock: 0xb89b6a,
    treeVariant: 'cactus',
    treeChance: 0.055,
    rockChance: 0.075,
    bushChance: 0.04,
    flowerChance: 0.045,
    lampChance: 0,
  },
];

export function themeIndexForRow(row: number): number {
  return Math.floor(Math.max(0, row) / THEME_LENGTH) % THEMES.length;
}

export function themeForRow(row: number): Theme {
  return THEMES[themeIndexForRow(row)];
}

export function themeStartRow(index: number): number {
  return Math.max(0, index) * THEME_LENGTH;
}
