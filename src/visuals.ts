import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Shared runtime textures, low-poly geometry helpers and the sky system. */

let blobTexture: THREE.Texture | null = null;
let glowTexture: THREE.Texture | null = null;
let waterTexture: THREE.Texture | null = null;

export function canvasTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 128, h = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function getBlobTexture(): THREE.Texture {
  if (!blobTexture) {
    blobTexture = canvasTexture((ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,.92)');
      g.addColorStop(0.38, 'rgba(0,0,0,.55)');
      g.addColorStop(0.72, 'rgba(0,0,0,.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return blobTexture;
}

export function getGlowTexture(): THREE.Texture {
  if (!glowTexture) {
    glowTexture = canvasTexture((ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.16, 'rgba(255,255,255,.85)');
      g.addColorStop(0.42, 'rgba(255,255,255,.24)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return glowTexture;
}

export function getWaterTexture(): THREE.Texture {
  if (!waterTexture) {
    waterTexture = canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#3ecdea';
      ctx.fillRect(0, 0, w, h);
      const shades = ['rgba(255,255,255,.20)', 'rgba(255,255,255,.10)', 'rgba(8,94,150,.10)'];
      for (let row = 0; row < 8; row++) {
        ctx.fillStyle = shades[row % shades.length];
        const y = row * 16 + 4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * 4 + row) * 2.4);
        }
        ctx.lineTo(w, y + 5);
        for (let x = w; x >= 0; x -= 8) {
          ctx.lineTo(x, y + 5 + Math.sin((x / w) * Math.PI * 4 + row) * 2.4);
        }
        ctx.closePath();
        ctx.fill();
      }
    }, 128, 128);
    waterTexture.wrapS = THREE.RepeatWrapping;
    waterTexture.wrapT = THREE.RepeatWrapping;
    waterTexture.repeat.set(5, 1);
  }
  return waterTexture;
}

export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('uv1');
  const c = new THREE.Color(color);
  const count = geo.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export function box(
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  color?: THREE.ColorRepresentation,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return color === undefined ? geo : paint(geo, color);
}

export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BufferGeometry();
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('mergeGeometries failed');
  parts.forEach((part) => part.dispose());
  return merged;
}

const shadowGeometry = new THREE.PlaneGeometry(1, 1);
const shadowMaterials = new Map<number, THREE.MeshBasicMaterial>();

function shadowMaterial(opacity: number): THREE.MeshBasicMaterial {
  const key = Math.round(opacity * 100);
  let material = shadowMaterials.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({
      map: getBlobTexture(),
      transparent: true,
      depthWrite: false,
      color: 0x000000,
      opacity,
    });
    shadowMaterials.set(key, material);
  }
  return material;
}

export function makeShadow(width: number, depth: number, opacity = 0.36): THREE.Mesh {
  const mesh = new THREE.Mesh(shadowGeometry, shadowMaterial(opacity));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.scale.set(width, depth, 1);
  mesh.renderOrder = 1;
  return mesh;
}

export type VehicleKind = 'car' | 'truck' | 'bus';

const vehicleCache = new Map<string, THREE.BufferGeometry>();

export function vehicleGeometry(kind: VehicleKind, color: number): THREE.BufferGeometry {
  const key = `${kind}:${color}`;
  const cached = vehicleCache.get(key);
  if (cached) return cached;

  const parts: THREE.BufferGeometry[] = [];
  const dark = 0x22262d;
  const glass = 0x9edcf0;
  const light = 0xfff3c2;
  const red = 0xff5846;
  const shade = new THREE.Color(color).multiplyScalar(0.72).getHex();

  if (kind === 'car') {
    parts.push(box(1.50, 0.38, 0.62, 0, 0.31, 0, color));
    parts.push(box(0.80, 0.30, 0.54, -0.08, 0.63, 0, 0xf2efe3));
    parts.push(box(0.03, 0.20, 0.42, 0.33, 0.64, 0, glass));
    parts.push(box(0.03, 0.18, 0.40, -0.49, 0.63, 0, glass));
    parts.push(box(0.06, 0.13, 0.58, 0.76, 0.32, 0, dark));
    parts.push(box(0.06, 0.13, 0.58, -0.76, 0.32, 0, dark));
    parts.push(box(0.04, 0.10, 0.14, 0.77, 0.40, -0.20, light));
    parts.push(box(0.04, 0.10, 0.14, 0.77, 0.40, 0.20, light));
    parts.push(box(0.04, 0.09, 0.12, -0.77, 0.40, -0.20, red));
    parts.push(box(0.04, 0.09, 0.12, -0.77, 0.40, 0.20, red));
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.32, 0.32]) {
        parts.push(box(0.28, 0.26, 0.14, sx, 0.14, sz, dark));
      }
    }
  } else if (kind === 'truck') {
    parts.push(box(1.85, 0.62, 0.66, -0.35, 0.49, 0, 0xf1eee4));
    parts.push(box(1.88, 0.08, 0.68, -0.35, 0.38, 0, color));
    parts.push(box(0.82, 0.52, 0.64, 0.92, 0.43, 0, color));
    parts.push(box(0.04, 0.24, 0.48, 1.32, 0.50, 0, glass));
    parts.push(box(0.04, 0.12, 0.58, 1.35, 0.30, 0, dark));
    parts.push(box(0.04, 0.10, 0.14, 1.36, 0.34, -0.21, light));
    parts.push(box(0.04, 0.10, 0.14, 1.36, 0.34, 0.21, light));
    parts.push(box(0.04, 0.10, 0.52, -1.29, 0.42, 0, shade));
    for (const sx of [-0.80, 0.18, 0.90]) {
      for (const sz of [-0.34, 0.34]) {
        parts.push(box(0.30, 0.28, 0.14, sx, 0.15, sz, dark));
      }
    }
  } else {
    parts.push(box(2.55, 0.62, 0.68, 0, 0.44, 0, color));
    parts.push(box(2.50, 0.14, 0.62, 0, 0.80, 0, 0xf4f1e6));
    for (let i = 0; i < 4; i++) {
      parts.push(box(0.36, 0.24, 0.04, -0.84 + i * 0.56, 0.53, 0.35, glass));
      parts.push(box(0.36, 0.24, 0.04, -0.84 + i * 0.56, 0.53, -0.35, glass));
    }
    parts.push(box(0.05, 0.12, 0.60, 1.29, 0.34, 0, dark));
    parts.push(box(0.05, 0.12, 0.60, -1.29, 0.34, 0, dark));
    parts.push(box(0.05, 0.10, 0.16, 1.31, 0.46, -0.22, light));
    parts.push(box(0.05, 0.10, 0.16, 1.31, 0.46, 0.22, light));
    for (const sx of [-0.86, 0.86]) {
      for (const sz of [-0.35, 0.35]) {
        parts.push(box(0.30, 0.28, 0.14, sx, 0.15, sz, dark));
      }
    }
  }

  const merged = mergeParts(parts);
  vehicleCache.set(key, merged);
  return merged;
}

const logCache = new Map<number, THREE.BufferGeometry>();

export function logGeometry(length: number): THREE.BufferGeometry {
  const key = Math.round(length * 2) / 2;
  const cached = logCache.get(key);
  if (cached) return cached;
  const parts: THREE.BufferGeometry[] = [
    box(key, 0.32, 0.42, 0, 0, 0, 0x8a5a33),
    box(key * 0.96, 0.035, 0.32, 0, 0.168, 0, 0xa26b3d),
    box(0.09, 0.34, 0.44, -key / 2, 0, 0, 0x714528),
    box(0.09, 0.34, 0.44, key / 2, 0, 0, 0x714528),
    box(0.03, 0.22, 0.24, -key / 2 - 0.015, 0, 0, 0xc1915a),
    box(0.03, 0.22, 0.24, key / 2 + 0.015, 0, 0, 0xc1915a),
    box(0.10, 0.10, 0.22, key * 0.22, 0.20, 0.14, 0x744a2a),
    box(key * 0.24, 0.025, 0.26, -key * 0.19, 0.19, 0.015, 0x5da34b),
    box(key * 0.15, 0.028, 0.19, key * 0.20, 0.19, -0.06, 0x73b957),
    box(key * 0.18, 0.03, 0.10, key * 0.02, 0.19, 0.15, 0x6aa84c),
  ];
  const merged = mergeParts(parts);
  logCache.set(key, merged);
  return merged;
}

const trainCache = new Map<number, THREE.BufferGeometry>();

export function trainGeometry(color: number): THREE.BufferGeometry {
  const cached = trainCache.get(color);
  if (cached) return cached;
  const glass = 0xbfe9ff;
  const dark = 0x232730;
  const stripe = 0xffcf4a;
  const shade = new THREE.Color(color).multiplyScalar(0.72).getHex();
  const light = new THREE.Color(color).multiplyScalar(1.16).getHex();
  const parts: THREE.BufferGeometry[] = [];

  // Long undercarriage and two passenger cars behind the locomotive.
  parts.push(box(10.8, 0.16, 0.80, 0, 0.20, 0, dark));
  for (const [center, length] of [[-3.55, 3.0], [-0.1, 3.0]] as const) {
    parts.push(box(length, 0.62, 0.76, center, 0.58, 0, color));
    parts.push(box(length + 0.10, 0.12, 0.78, center, 0.96, 0, shade));
    parts.push(box(length + 0.04, 0.10, 0.80, center, 0.38, 0, stripe));
    parts.push(box(0.10, 0.44, 0.72, center - length / 2, 0.55, 0, dark));
    parts.push(box(0.10, 0.44, 0.72, center + length / 2, 0.55, 0, dark));
    for (let i = 0; i < 4; i++) {
      const wx = center - 1.08 + i * 0.72;
      parts.push(box(0.46, 0.22, 0.04, wx, 0.62, 0.385, glass));
      parts.push(box(0.46, 0.22, 0.04, wx, 0.62, -0.385, glass));
    }
    for (const wx of [center - 1.0, center + 1.0]) {
      for (const wz of [-0.34, 0.34]) parts.push(box(0.30, 0.18, 0.12, wx, 0.08, wz, dark));
    }
  }

  // Locomotive nose and cab.
  parts.push(box(2.9, 0.68, 0.80, 3.95, 0.58, 0, color));
  parts.push(box(2.72, 0.34, 0.72, 3.95, 0.99, 0, light));
  parts.push(box(2.98, 0.10, 0.82, 3.95, 0.38, 0, stripe));
  parts.push(box(0.28, 0.78, 0.76, 5.32, 0.53, 0, shade));
  parts.push(box(0.24, 0.26, 0.60, 5.30, 0.86, 0, dark));
  parts.push(box(0.04, 0.20, 0.44, 5.44, 0.82, 0, glass));
  parts.push(box(0.05, 0.13, 0.16, 5.46, 0.56, -0.24, 0xfff3c2));
  parts.push(box(0.05, 0.13, 0.16, 5.46, 0.56, 0.24, 0xfff3c2));
  parts.push(box(0.26, 0.36, 0.26, 4.55, 1.30, 0, dark));
  parts.push(box(0.14, 0.10, 0.14, 4.55, 1.50, 0, dark));
  parts.push(box(0.34, 0.20, 0.46, 3.50, 1.30, 0, shade));
  parts.push(box(0.04, 0.16, 0.40, 3.28, 1.30, 0, glass));
  for (const wx of [2.9, 4.7]) {
    for (const wz of [-0.35, 0.35]) parts.push(box(0.36, 0.20, 0.12, wx, 0.08, wz, dark));
  }
  const merged = mergeParts(parts);
  trainCache.set(color, merged);
  return merged;
}

const TRAIN_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.55,
  metalness: 0.18,
  flatShading: true,
});

export function makeTrainMesh(color: number): THREE.Mesh {
  return new THREE.Mesh(trainGeometry(color), TRAIN_MATERIAL);
}

export function makeLabelTexture(text: string, accent = '#ffd447'): THREE.Texture {
  return canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(34, 46, 31, .94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.font = '900 54px "Microsoft YaHei", "PingFang SC", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = accent;
    ctx.fillText(text, w / 2, h / 2 + 2);
  }, 512, 128);
}

const VEHICLE_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.62,
  metalness: 0.08,
  flatShading: true,
});

export function makeVehicleMesh(kind: VehicleKind, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(vehicleGeometry(kind, color), VEHICLE_MATERIAL);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

const LOG_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
  flatShading: true,
});

export function makeLogMesh(length: number): THREE.Mesh {
  return new THREE.Mesh(logGeometry(length), LOG_MATERIAL);
}

/* ------------------------------------------------------------------ sky */

export interface SkyPalette {
  name: string;
  top: number;
  horizon: number;
  fog: number;
  sun: number;
  sunGlow: number;
  hemiSky: number;
  hemiGround: number;
  sunLight: number;
  hemiIntensity: number;
  sunIntensity: number;
  stars: number;
  cloud: number;
}

export const SKY_PALETTES: SkyPalette[] = [
  {
    name: '清晨',
    top: 0x7cc4f2, horizon: 0xffe9be, fog: 0xffe9be,
    sun: 0xfff2c8, sunGlow: 0xffcf7a,
    hemiSky: 0xdff3ff, hemiGround: 0x8a7a5a,
    sunLight: 0xffedc4, hemiIntensity: 1.05, sunIntensity: 2.0,
    stars: 0, cloud: 0xfffaf0,
  },
  {
    name: '正午',
    top: 0x4aa4e8, horizon: 0xc6efff, fog: 0xc6efff,
    sun: 0xfffbe8, sunGlow: 0xfff0a8,
    hemiSky: 0xd6f0ff, hemiGround: 0x7f8a5a,
    sunLight: 0xfff8e0, hemiIntensity: 1.15, sunIntensity: 2.25,
    stars: 0, cloud: 0xffffff,
  },
  {
    name: '黄昏',
    top: 0x6a58bb, horizon: 0xffb36b, fog: 0xffb36b,
    sun: 0xffb45e, sunGlow: 0xff7c3c,
    hemiSky: 0xffcfa8, hemiGround: 0x6b5a48,
    sunLight: 0xffb070, hemiIntensity: 0.85, sunIntensity: 1.95,
    stars: 0.18, cloud: 0xffd9c2,
  },
  {
    name: '夜晚',
    top: 0x0d1742, horizon: 0x4b4380, fog: 0x3a3566,
    sun: 0xe8edff, sunGlow: 0x8fa8ff,
    hemiSky: 0x6e80c8, hemiGround: 0x2c2a3e,
    sunLight: 0x9fb2ff, hemiIntensity: 0.68, sunIntensity: 1.25,
    stars: 0.9, cloud: 0x9aa4cf,
  },
];

export class SkySystem {
  readonly group = new THREE.Group();
  private domeMaterial: THREE.ShaderMaterial;
  private sunSprite: THREE.Sprite;
  private sunCore: THREE.Sprite;
  private stars: THREE.Points;
  private starMaterial: THREE.PointsMaterial;
  private clouds: THREE.Group;
  private cloudMaterial: THREE.MeshBasicMaterial;
  private current = {
    top: new THREE.Color(0x4aa4e8),
    horizon: new THREE.Color(0xc6efff),
    sun: new THREE.Color(0xfffbe8),
    sunGlow: new THREE.Color(0xfff0a8),
    stars: 0,
    cloud: new THREE.Color(0xffffff),
  };
  private target = {
    top: new THREE.Color(0x4aa4e8),
    horizon: new THREE.Color(0xc6efff),
    sun: new THREE.Color(0xfffbe8),
    sunGlow: new THREE.Color(0xfff0a8),
    stars: 0,
    cloud: new THREE.Color(0xffffff),
  };

  constructor() {
    this.domeMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: this.current.top },
        uHorizon: { value: this.current.horizon },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.9 + 0.08, 0.0, 1.0);
          vec3 color = mix(uHorizon, uTop, pow(h, 0.72));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), this.domeMaterial);
    dome.renderOrder = -30;
    this.group.add(dome);

    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sunSprite.position.set(-95, 58, -215);
    this.sunSprite.scale.setScalar(90);
    this.group.add(this.sunSprite);

    this.sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }));
    this.sunCore.position.copy(this.sunSprite.position);
    this.sunCore.scale.setScalar(28);
    this.group.add(this.sunCore);

    const positions: number[] = [];
    for (let i = 0; i < 320; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.05 + Math.random() * 0.9);
      const radius = 245;
      positions.push(
        Math.cos(theta) * Math.sin(phi) * radius,
        Math.cos(phi) * radius,
        Math.sin(theta) * Math.sin(phi) * radius,
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.7,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      sizeAttenuation: true,
    });
    this.stars = new THREE.Points(starGeo, this.starMaterial);
    this.stars.renderOrder = -20;
    this.group.add(this.stars);

    this.cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.9 });
    this.clouds = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Group();
      const puffs = 2 + Math.floor(Math.random() * 3);
      const baseX = (Math.random() - 0.5) * 260;
      const baseY = 18 + Math.random() * 42;
      const baseZ = -120 - Math.random() * 130;
      for (let p = 0; p < puffs; p++) {
        const w = 8 + Math.random() * 12;
        const h = 3 + Math.random() * 4;
        const d = 6 + Math.random() * 8;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geo, this.cloudMaterial);
        mesh.position.set(baseX + (p - puffs / 2) * 9, baseY + Math.random() * 3, baseZ);
        cloud.add(mesh);
      }
      this.clouds.add(cloud);
    }
    this.group.add(this.clouds);
  }

  setPalette(palette: SkyPalette): void {
    this.target.top.setHex(palette.top);
    this.target.horizon.setHex(palette.horizon);
    this.target.sun.setHex(palette.sun);
    this.target.sunGlow.setHex(palette.sunGlow);
    this.target.stars = palette.stars;
    this.target.cloud.setHex(palette.cloud);
  }

  update(dt: number, camera: THREE.Camera): void {
    const k = 1 - Math.exp(-dt * 1.8);
    this.current.top.lerp(this.target.top, k);
    this.current.horizon.lerp(this.target.horizon, k);
    this.current.sun.lerp(this.target.sun, k);
    this.current.sunGlow.lerp(this.target.sunGlow, k);
    this.current.cloud.lerp(this.target.cloud, k);
    this.current.stars += (this.target.stars - this.current.stars) * k;

    const uniforms = this.domeMaterial.uniforms;
    (uniforms.uTop.value as THREE.Color).copy(this.current.top);
    (uniforms.uHorizon.value as THREE.Color).copy(this.current.horizon);
    (this.sunSprite.material as THREE.SpriteMaterial).color.copy(this.current.sunGlow);
    (this.sunCore.material as THREE.SpriteMaterial).color.copy(this.current.sun);
    this.starMaterial.opacity = this.current.stars;
    this.cloudMaterial.color.copy(this.current.cloud);

    this.group.position.copy(camera.position);
    this.clouds.children.forEach((cloud, i) => {
      cloud.position.x = Math.sin(performance.now() * 0.00003 + i) * 8;
    });
    this.stars.rotation.y += dt * 0.004;
  }
}

const lightingScratch = {
  fog: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  sun: new THREE.Color(),
};

/** Blend the scene fog + lights toward a sky palette without per-frame allocations. */
export function applyLighting(
  scene: THREE.Scene,
  hemi: THREE.HemisphereLight,
  sun: THREE.DirectionalLight,
  palette: SkyPalette,
  dt: number,
): void {
  const k = 1 - Math.exp(-dt * 1.8);
  lightingScratch.fog.setHex(palette.fog);
  lightingScratch.hemiSky.setHex(palette.hemiSky);
  lightingScratch.hemiGround.setHex(palette.hemiGround);
  lightingScratch.sun.setHex(palette.sunLight);
  scene.fog!.color.lerp(lightingScratch.fog, k);
  hemi.color.lerp(lightingScratch.hemiSky, k);
  hemi.groundColor.lerp(lightingScratch.hemiGround, k);
  hemi.intensity += (palette.hemiIntensity - hemi.intensity) * k;
  sun.color.lerp(lightingScratch.sun, k);
  sun.intensity += (palette.sunIntensity - sun.intensity) * k;
}
