export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  depth: number;
  scale: number;
  visible: boolean;
}

export interface CameraParams {
  camZ: number;
  focal: number;
  cx: number;
  cy: number;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = Math.max(1e-6, edge1 - edge0);
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutBack(t: number, overshoot = 1.55): number {
  const c = clamp(t, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + overshoot * Math.pow(c - 1, 2);
}

export function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-8) {
    return { x: 0, y: 0, z: 1 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function rotY(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: v.x * c + v.z * s,
    y: v.y,
    z: -v.x * s + v.z * c,
  };
}

export function rotX(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: v.x,
    y: v.y * c - v.z * s,
    z: v.y * s + v.z * c,
  };
}

export function projectPoint(v: Vec3, cam: CameraParams): ProjectedPoint {
  const dz = cam.camZ - v.z;
  if (dz <= 25) {
    return { sx: 0, sy: 0, depth: dz, scale: 0, visible: false };
  }
  const scale = cam.focal / dz;
  return {
    sx: cam.cx + v.x * scale,
    sy: cam.cy + v.y * scale,
    depth: dz,
    scale,
    visible: true,
  };
}

export const KEY_LIGHT: Vec3 = normalize({ x: -0.52, y: -0.44, z: 0.73 });
export const FILL_LIGHT: Vec3 = normalize({ x: 0.64, y: 0.22, z: 0.74 });
export const RIM_LIGHT: Vec3 = normalize({ x: 0.14, y: -0.72, z: -0.68 });

export function computeThreePointLighting(normal: Vec3, emissive = 0): number {
  const key = Math.max(0, dot(normal, KEY_LIGHT));
  const fill = Math.max(0, dot(normal, FILL_LIGHT));
  const rim = Math.pow(Math.max(0, dot(normal, RIM_LIGHT)), 2.2);
  const intensity = 0.24 + key * 0.74 + fill * 0.26 + rim * 0.34 + emissive;
  return clamp(intensity, 0.16, 1.38);
}

export function shadeColor(base: RGB, intensity: number, rimBoost = 0): RGB {
  return {
    r: clamp(Math.round(base.r * intensity + rimBoost * 42), 0, 255),
    g: clamp(Math.round(base.g * intensity + rimBoost * 62), 0, 255),
    b: clamp(Math.round(base.b * intensity + rimBoost * 85), 0, 255),
  };
}

export function rgbToCss(color: RGB, alpha: number): string {
  const a = clamp(alpha, 0, 1).toFixed(3);
  return `rgba(${color.r},${color.g},${color.b},${a})`;
}
