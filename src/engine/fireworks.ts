import { RGB, Vec3, clamp, mulberry32 } from './math3d';

export interface FireworkParticle {
  pos: Vec3;
  vel: Vec3;
  char: string;
  color: RGB;
  age: number;
  life: number;
  size: number;
  isSparkle: boolean;
  isCore: boolean;
}

export interface FireworkRocket {
  pos: Vec3;
  vel: Vec3;
  targetY: number;
  paletteIndex: number;
  trailTick: number;
  color: RGB;
}

const BURST_PALETTES: RGB[][] = [
  // Champagne Gold & Warm Amber
  [
    { r: 255, g: 244, b: 196 },
    { r: 255, g: 214, b: 92 },
    { r: 255, g: 158, b: 64 },
  ],
  // Arch Ice Cyan & Electric White-Gold
  [
    { r: 224, g: 248, b: 255 },
    { r: 72, g: 204, b: 255 },
    { r: 255, g: 224, b: 112 },
  ],
  // Festive Ruby Crimson & Champagne
  [
    { r: 255, g: 232, b: 228 },
    { r: 255, g: 88, b: 96 },
    { r: 255, g: 204, b: 96 },
  ],
  // Aurora Emerald & Starlight
  [
    { r: 226, g: 255, b: 238 },
    { r: 76, g: 236, b: 156 },
    { r: 255, g: 226, b: 118 },
  ],
];

const TIP_CHARS = ['*', '2', '0', '2', '7', '+'];
const TAIL_CHARS = ['w', 'i', 's', 'h', 'j', 'o', 'y', '·', ':'];

export class FireworkSystem {
  public particles: FireworkParticle[] = [];
  public rockets: FireworkRocket[] = [];
  private rand: () => number;
  private burstCounter = 0;

  constructor(seed = 2027999) {
    this.rand = mulberry32(seed);
  }

  public launchRocket(target: Vec3, paletteIndex?: number): void {
    const palIdx =
      paletteIndex !== undefined
        ? Math.abs(paletteIndex) % BURST_PALETTES.length
        : this.burstCounter % BURST_PALETTES.length;
    this.burstCounter += 1;

    const startY = 265;
    const travelTime = 0.62 + this.rand() * 0.2;
    const startX = target.x * 0.72 + (this.rand() - 0.5) * 36;
    const startZ = target.z * 0.72;

    this.rockets.push({
      pos: { x: startX, y: startY, z: startZ },
      vel: {
        x: (target.x - startX) / travelTime,
        y: (target.y - startY) / travelTime,
        z: (target.z - startZ) / travelTime,
      },
      targetY: target.y,
      paletteIndex: palIdx,
      trailTick: 0,
      color: BURST_PALETTES[palIdx][1],
    });
  }

  /**
   * Spawns a rich, layered 3D chrysanthemum ASCII firework burst with
   * luminous radial streaks (head + trailing tail particles along each ray).
   */
  public spawnBurst(origin: Vec3, rayCount = 36, paletteIndex?: number): void {
    const palIdx =
      paletteIndex !== undefined
        ? Math.abs(paletteIndex) % BURST_PALETTES.length
        : this.burstCounter % BURST_PALETTES.length;
    this.burstCounter += 1;
    const palette = BURST_PALETTES[palIdx];

    // Keep particle pool comfortably bounded for buttery 60fps rendering
    if (this.particles.length > 780) {
      this.particles.splice(0, this.particles.length - 560);
    }

    // Core luminous starburst flash ("2027" + "*")
    const coreTokens = ['2', '0', '2', '7', '*', '+'];
    for (let c = 0; c < coreTokens.length; c += 1) {
      const a = (c / coreTokens.length) * Math.PI * 2;
      this.particles.push({
        pos: {
          x: origin.x + Math.cos(a) * 6,
          y: origin.y + Math.sin(a) * 6,
          z: origin.z,
        },
        vel: {
          x: Math.cos(a) * 28,
          y: Math.sin(a) * 28,
          z: (this.rand() - 0.5) * 24,
        },
        char: coreTokens[c],
        color: palette[0],
        age: 0,
        life: 0.72 + this.rand() * 0.28,
        size: 13,
        isSparkle: false,
        isCore: true,
      });
    }

    // Fibonacci sphere distribution for balanced 3D chrysanthemum rays
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < rayCount; i += 1) {
      const yDir = 1 - (i / Math.max(1, rayCount - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - yDir * yDir));
      const theta = goldenAngle * i + (this.rand() - 0.5) * 0.14;
      const dx = Math.cos(theta) * radiusAtY;
      const dy = yDir;
      const dz = Math.sin(theta) * radiusAtY;

      const baseSpeed = 148 + this.rand() * 78;
      const rayLife = 1.55 + this.rand() * 0.65;

      // Spawn 3 staggered nodes along each ray so bursts read as glowing ASCII streaks
      const segments = [
        { speedMul: 1.0, color: palette[0], size: 12, char: TIP_CHARS[i % TIP_CHARS.length], sparkle: true },
        { speedMul: 0.76, color: palette[1], size: 10, char: TAIL_CHARS[i % TAIL_CHARS.length], sparkle: false },
        { speedMul: 0.52, color: palette[2], size: 8, char: '·', sparkle: false },
      ];

      for (let s = 0; s < segments.length; s += 1) {
        const seg = segments[s];
        const spd = baseSpeed * seg.speedMul;
        this.particles.push({
          pos: { x: origin.x, y: origin.y, z: origin.z },
          vel: {
            x: dx * spd,
            y: dy * spd - 18,
            z: dz * spd,
          },
          char: seg.char,
          color: seg.color,
          age: 0,
          life: rayLife - s * 0.18,
          size: seg.size,
          isSparkle: seg.sparkle,
          isCore: false,
        });
      }
    }
  }

  public step(dtSec: number): number {
    const dt = clamp(dtSec, 0, 0.05);
    let detonations = 0;

    // 1. Advance rising rockets
    let nextRocketIdx = 0;
    for (let i = 0; i < this.rockets.length; i += 1) {
      const r = this.rockets[i];
      r.pos.x += r.vel.x * dt;
      r.pos.y += r.vel.y * dt;
      r.pos.z += r.vel.z * dt;
      r.trailTick += dt;

      if (r.trailTick >= 0.02) {
        r.trailTick = 0;
        this.particles.push({
          pos: { x: r.pos.x, y: r.pos.y + 4, z: r.pos.z },
          vel: {
            x: (this.rand() - 0.5) * 16,
            y: 30 + this.rand() * 20,
            z: (this.rand() - 0.5) * 16,
          },
          char: this.rand() > 0.5 ? '|' : '·',
          color: r.color,
          age: 0,
          life: 0.42 + this.rand() * 0.16,
          size: 9,
          isSparkle: false,
          isCore: false,
        });
      }

      if (r.pos.y <= r.targetY) {
        this.spawnBurst(
          { x: r.pos.x, y: r.pos.y, z: r.pos.z },
          38,
          r.paletteIndex
        );
        detonations += 1;
        continue;
      }

      this.rockets[nextRocketIdx] = r;
      nextRocketIdx += 1;
    }
    this.rockets.length = nextRocketIdx;

    // 2. Advance burst particles with smooth chrysanthemum drag and gentle gravity
    const drag = Math.pow(0.26, dt);
    const gravity = 64;

    let writeIdx = 0;
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) continue;

      p.vel.x *= drag;
      p.vel.y = p.vel.y * drag + gravity * dt;
      p.vel.z *= drag;

      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;

      this.particles[writeIdx] = p;
      writeIdx += 1;
    }
    this.particles.length = writeIdx;

    return detonations;
  }

  public clear(): void {
    this.particles.length = 0;
    this.rockets.length = 0;
  }
}
