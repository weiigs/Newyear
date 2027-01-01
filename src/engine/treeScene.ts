import {
  RGB,
  Vec3,
  clamp,
  easeOutBack,
  easeOutCubic,
  mulberry32,
  normalize,
  smoothstep,
} from './math3d';

export type PointLayer =
  | 'trunk'
  | 'pine'
  | 'snowTip'
  | 'garland'
  | 'ornament'
  | 'star';

export interface ScenePoint {
  pos: Vec3;
  normal: Vec3;
  char: string;
  baseColor: RGB;
  layer: PointLayer;
  revealStart: number;
  revealEnd: number;
  sizeTier: number;
  phase: number;
  emissive: number;
}

export interface FloatingWord {
  word: string;
  basePos: Vec3;
  driftAmp: number;
  driftSpeed: number;
  phase: number;
  alpha: number;
  size: number;
  tint: RGB;
}

export interface SnowParticle {
  x: number;
  y: number;
  z: number;
  fallSpeed: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  char: string;
  alpha: number;
}

export interface CometSample {
  pos: Vec3;
  char: string;
  color: RGB;
  alpha: number;
  size: number;
  isHead: boolean;
}

const LAYER_WORDS: Record<PointLayer, string[]> = {
  trunk: ['cedar', 'root', 'wood', '2027', 'earth', 'warm'],
  pine: ['pine', 'spruce', 'winter', 'evergreen', 'needle', 'forest', '2027'],
  snowTip: ['snow', 'frost', 'ice', 'crystal', 'flurry', 'drift'],
  garland: ['gold', 'glow', 'spark', '2027', 'light', 'ribbon', 'shine'],
  ornament: ['wish', 'joy', 'hope', 'magic', 'cheer', 'dream', '2027'],
  star: ['star', 'north', '2027', 'shine', 'aurora', 'nova'],
};

const AMBIENT_WORDS = [
  '2027',
  'winter',
  'pine',
  'snow',
  'frost',
  'gold',
  'star',
  'wish',
  'hope',
  'warmth',
  'spark',
  'magic',
  'glow',
  'midnight',
  'aurora',
];

function createTokenStreamer(words: string[]): () => string {
  const joined = words.join('');
  let idx = 0;
  return () => {
    const ch = joined[idx % joined.length];
    idx += 1;
    return ch;
  };
}

export function generateTreeCloud(seed = 20270101): ScenePoint[] {
  const rand = mulberry32(seed);
  const points: ScenePoint[] = [];

  const trunkStream = createTokenStreamer(LAYER_WORDS.trunk);
  const pineStream = createTokenStreamer(LAYER_WORDS.pine);
  const snowStream = createTokenStreamer(LAYER_WORDS.snowTip);
  const garlandStream = createTokenStreamer(LAYER_WORDS.garland);
  const ornamentStream = createTokenStreamer(LAYER_WORDS.ornament);
  const starStream = createTokenStreamer(LAYER_WORDS.star);

  // 1. Dense Sculpted Cedar Trunk & Flared Base Pedestal (y from +274 up to +180)
  const trunkRings = 22;
  for (let r = 0; r < trunkRings; r += 1) {
    const v = r / (trunkRings - 1);
    const y = 274 - v * 96;
    const baseRadius = 35 * (1 - v * 0.36) + (r < 4 ? Math.pow(4 - r, 1.35) * 4.5 : 0);
    const count = 28;
    for (let i = 0; i < count; i += 1) {
      const theta = (i / count) * Math.PI * 2 + r * 0.11;
      const flute = 1 + 0.08 * Math.sin(theta * 6);
      const radius = baseRadius * flute;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      points.push({
        pos: { x, y, z },
        normal: normalize({ x: Math.cos(theta), y: -0.08, z: Math.sin(theta) }),
        char: trunkStream(),
        baseColor: {
          r: 176 + Math.round(rand() * 28),
          g: 126 + Math.round(rand() * 22),
          b: 76 + Math.round(rand() * 16),
        },
        layer: 'trunk',
        revealStart: 0.02 + v * 0.11,
        revealEnd: 0.13 + v * 0.12,
        sizeTier: 1,
        phase: rand() * Math.PI * 2,
        emissive: 0.07,
      });
    }
  }

  // 2. Dense Velvety Sweeping Pine Bough Tiers (8 lush organic tiers)
  // Coordinates: y = +204 (bottom skirt) up to y = -238 (apex tip)
  const tierCount = 8;
  for (let tier = 0; tier < tierCount; tier += 1) {
    const tierFrac = tier / (tierCount - 1); // 0 = bottom, 1 = top
    const tierTopY = 128 - tierFrac * 358;
    const tierHeight = 82 - tierFrac * 34;
    const tierMaxR = 204 * Math.pow(1 - tierFrac * 0.80, 0.92);
    const lobes = 10 - Math.floor(tierFrac * 3);
    const tierPhase = tier * 1.18;

    const ringSteps = 12 - Math.floor(tierFrac * 4);
    for (let ring = 0; ring < ringSteps; ring += 1) {
      const u = ring / Math.max(1, ringSteps - 1); // 0 = inner stem, 1 = outer drooping tip
      const droop = Math.pow(u, 1.32) * tierHeight;
      const tipCurl = u > 0.84 ? -(u - 0.84) * 28 : 0;
      const baseY = tierTopY + droop + tipCurl;
      const baseRadius = (0.12 + u * 0.88) * tierMaxR;
      const ptsInRing = Math.max(20, Math.round(baseRadius * 0.46));

      for (let k = 0; k < ptsInRing; k += 1) {
        const theta = (k / ptsInRing) * Math.PI * 2 + ring * 0.16 + (rand() - 0.5) * 0.04;
        const lobeWave = Math.sin(theta * lobes + tierPhase);
        const radius = baseRadius * (1 + 0.16 * lobeWave * u) + (rand() - 0.5) * 3.5;
        const y = baseY + lobeWave * 6 * u + (rand() - 0.5) * 3;
        const x = Math.cos(theta) * radius;
        const z = Math.sin(theta) * radius;

        const isFrostCrest = u > 0.78 && lobeWave > 0.12 && rand() < 0.48;
        const revealBase = 0.10 + tierFrac * 0.44 + u * 0.07;

        if (isFrostCrest) {
          points.push({
            pos: { x, y: y - 2.5, z },
            normal: normalize({ x: Math.cos(theta) * 0.62, y: -0.78, z: Math.sin(theta) * 0.62 }),
            char: snowStream(),
            baseColor: {
              r: 214 + Math.round(rand() * 34),
              g: 238 + Math.round(rand() * 17),
              b: 255,
            },
            layer: 'snowTip',
            revealStart: revealBase + 0.04,
            revealEnd: revealBase + 0.16,
            sizeTier: 1,
            phase: rand() * Math.PI * 2,
            emissive: 0.24,
          });
        } else {
          // Layered deep spruce interior transitioning to bright alpine emerald tips
          const greenBoost = u * 56 + tierFrac * 24 + (rand() - 0.5) * 16;
          points.push({
            pos: { x, y, z },
            normal: normalize({ x: Math.cos(theta) * 0.85, y: -0.45, z: Math.sin(theta) * 0.85 }),
            char: pineStream(),
            baseColor: {
              r: clamp(Math.round(34 + u * 48 + rand() * 14), 22, 118),
              g: clamp(Math.round(122 + greenBoost), 94, 224),
              b: clamp(Math.round(82 + u * 30 + rand() * 14), 60, 152),
            },
            layer: 'pine',
            revealStart: revealBase,
            revealEnd: revealBase + 0.13,
            sizeTier: u > 0.72 ? 2 : 1,
            phase: rand() * Math.PI * 2,
            emissive: 0.08,
          });
        }
      }
    }
  }

  // 3. Twin Braided Golden & Arch-Ice Garland Ribbons (3 parallel micro-threads per strand for lush woven thickness)
  const garlandStrands = 2;
  const garlandSteps = 165;
  for (let s = 0; s < garlandStrands; s += 1) {
    const strandOffset = s * Math.PI;
    const isWarmGold = s === 0;
    for (let i = 0; i < garlandSteps; i += 1) {
      const t = i / (garlandSteps - 1);
      const turns = 4.6;
      const theta = t * Math.PI * 2 * turns + strandOffset;
      const y = 200 - t * 420;
      const silhouetteR = 204 * Math.pow(1 - t * 0.85, 0.92) + 11;
      const waveY = Math.sin(theta * 3) * 4.5 * (1 - t * 0.5);

      for (const offsetIdx of [-1, 0, 1]) {
        const subY = y + waveY + offsetIdx * 3.8;
        const subR = silhouetteR + (offsetIdx === 0 ? 2 : 0);
        const x = Math.cos(theta) * subR;
        const z = Math.sin(theta) * subR;
        points.push({
          pos: { x, y: subY, z },
          normal: normalize({ x: Math.cos(theta), y: -0.22, z: Math.sin(theta) }),
          char: garlandStream(),
          baseColor: isWarmGold
            ? offsetIdx === 0
              ? { r: 255, g: 224, b: 126 }
              : { r: 235, g: 174, b: 72 }
            : offsetIdx === 0
              ? { r: 138, g: 222, b: 255 }
              : { r: 44, g: 164, b: 230 },
          layer: 'garland',
          revealStart: 0.42 + t * 0.28,
          revealEnd: 0.54 + t * 0.28,
          sizeTier: offsetIdx === 0 ? 2 : 1,
          phase: t * 18 + s * Math.PI + offsetIdx * 0.4,
          emissive: offsetIdx === 0 ? 0.44 : 0.26,
        });
      }
    }
  }

  // 4. Dense 3D Spherical Glass Ornaments nestled along golden-angle phyllotaxis
  const ornamentCount = 28;
  const goldenAngle = 2.39996323;
  const ornamentPalette: RGB[] = [
    { r: 252, g: 82, b: 76 },   // ruby crimson
    { r: 255, g: 210, b: 96 },  // champagne gold
    { r: 66, g: 194, b: 255 },  // Arch sapphire ice
    { r: 250, g: 146, b: 74 },  // warm tangerine ember
  ];

  for (let o = 0; o < ornamentCount; o += 1) {
    const t = 0.08 + (o / (ornamentCount - 1)) * 0.80;
    const theta = o * goldenAngle + 0.4;
    const cy = 190 - t * 392;
    const cr = 194 * Math.pow(1 - t * 0.83, 0.92) + 5;
    const center: Vec3 = {
      x: Math.cos(theta) * cr,
      y: cy,
      z: Math.sin(theta) * cr,
    };
    const color = ornamentPalette[o % ornamentPalette.length];
    const orbRadius = 11.5 - t * 3.0;
    const orbSamples = 20;

    for (let j = 0; j < orbSamples; j += 1) {
      const phi = Math.acos(1 - (2 * (j + 0.5)) / orbSamples);
      const lam = Math.PI * (1 + Math.sqrt(5)) * j;
      const nx = Math.sin(phi) * Math.cos(lam);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(lam);
      points.push({
        pos: {
          x: center.x + nx * orbRadius,
          y: center.y + ny * orbRadius,
          z: center.z + nz * orbRadius,
        },
        normal: { x: nx, y: ny, z: nz },
        char: ornamentStream(),
        baseColor: color,
        layer: 'ornament',
        revealStart: 0.54 + t * 0.22,
        revealEnd: 0.66 + t * 0.22,
        sizeTier: 2,
        phase: o * 0.7 + j * 0.2,
        emissive: 0.30,
      });
    }
  }

  // 5. Sculpted Faceted 3D 5-Point / 8-Ray Crystalline Star at apex (y = -270)
  const starCenterY = -270;
  const starPoints = 5;
  const outerR = 46;
  const innerR = 19;
  const totalVerts = starPoints * 2;

  for (let vIdx = 0; vIdx < totalVerts; vIdx += 1) {
    const a0 = (vIdx / totalVerts) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((vIdx + 1) / totalVerts) * Math.PI * 2 - Math.PI / 2;
    const r0 = vIdx % 2 === 0 ? outerR : innerR;
    const r1 = (vIdx + 1) % 2 === 0 ? outerR : innerR;
    const p0x = Math.cos(a0) * r0;
    const p0y = Math.sin(a0) * r0;
    const p1x = Math.cos(a1) * r1;
    const p1y = Math.sin(a1) * r1;

    // Fill each triangular facet on front (+z) and back (-z) of the 3D star bipyramid
    for (const zSign of [-1, 1]) {
      const apexZ = zSign * 14;
      const rows = 6;
      for (let row = 1; row <= rows; row += 1) {
        const u = row / rows;
        const cols = row + 1;
        for (let col = 0; col < cols; col += 1) {
          const w = cols === 1 ? 0.5 : col / (cols - 1);
          const edgeX = p0x * (1 - w) + p1x * w;
          const edgeY = p0y * (1 - w) + p1y * w;
          const x = edgeX * u;
          const y = starCenterY + edgeY * u;
          const z = apexZ * (1 - u);

          points.push({
            pos: { x, y, z },
            normal: normalize({
              x: edgeX * 0.012,
              y: edgeY * 0.012,
              z: zSign * 0.92,
            }),
            char: starStream(),
            baseColor:
              u < 0.42
                ? { r: 255, g: 252, b: 224 }
                : { r: 255, g: 214, b: 94 },
            layer: 'star',
            revealStart: 0.74 + u * 0.1,
            revealEnd: 0.88 + u * 0.1,
            sizeTier: 2,
            phase: vIdx * 0.6 + u * 3,
            emissive: 0.54,
          });
        }
      }
    }
  }

  return points;
}

export function generateFloatingWords(seed = 20270202): FloatingWord[] {
  const rand = mulberry32(seed);
  const words: FloatingWord[] = [];
  const count = 44;
  const tints: RGB[] = [
    { r: 176, g: 216, b: 245 },
    { r: 245, g: 214, b: 140 },
    { r: 138, g: 214, b: 168 },
    { r: 205, g: 208, b: 216 },
  ];

  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = 235 + rand() * 205;
    const y = -305 + rand() * 610;
    words.push({
      word: AMBIENT_WORDS[i % AMBIENT_WORDS.length],
      basePos: {
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
      },
      driftAmp: 10 + rand() * 18,
      driftSpeed: 0.35 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
      alpha: 0.22 + rand() * 0.38,
      size: 8 + Math.round(rand() * 3),
      tint: tints[i % tints.length],
    });
  }

  return words;
}

export function generateSnow(seed = 20270303, count = 96): SnowParticle[] {
  const rand = mulberry32(seed);
  const glyphs = ['*', '.', '+', '·', 'o'];
  const snow: SnowParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    snow.push({
      x: (rand() - 0.5) * 760,
      y: (rand() - 0.5) * 780,
      z: (rand() - 0.5) * 560,
      fallSpeed: 18 + rand() * 34,
      swayAmp: 12 + rand() * 24,
      swaySpeed: 0.4 + rand() * 0.9,
      phase: rand() * Math.PI * 2,
      char: glyphs[i % glyphs.length],
      alpha: 0.18 + rand() * 0.45,
    });
  }

  return snow;
}

/**
 * Computes the 3D orbiting luminous Frost-Moth / Winter Comet Spirit + Stardust Trail
 * (inspired by the Morpho butterfly circling the bouquet in kinet.dev).
 */
export function sampleCometPoints(timeSec: number): CometSample[] {
  const samples: CometSample[] = [];
  const trailCount = 58;
  const tokens = '2027*wish*spark*aurora*hope*shine*';

  const getPathPos = (t: number): Vec3 => {
    const orbit = t * 0.85;
    const heightWave = Math.sin(t * 0.52) * 195 - 45;
    const normalizedH = clamp((heightWave + 265) / 480, 0, 1);
    const orbitRadius = 115 + normalizedH * 155 + Math.sin(t * 1.9) * 18;
    return {
      x: Math.cos(orbit) * orbitRadius,
      y: heightWave,
      z: Math.sin(orbit) * orbitRadius,
    };
  };

  const head = getPathPos(timeSec);
  const flapAngle = Math.sin(timeSec * 9.0) * 0.88;
  const cosF = Math.cos(flapAngle);
  const sinF = Math.sin(flapAngle);

  // Sculpted 3D flapping Winter Frost-Moth / Aurora Butterfly (matching the lush silhouette of the reference Morpho!)
  const wingGlyphs = 'aurora2027frostglow';
  let gIdx = 0;
  for (const side of [-1, 1]) {
    // Upper forewing + lower hindwing parametric silhouette
    for (let ring = 1; ring <= 4; ring += 1) {
      const rFrac = ring / 4;
      const steps = 6 + ring * 2;
      for (let s = 0; s < steps; s += 1) {
        const a = -0.85 + (s / (steps - 1)) * 1.95; // spans top wing to bottom wing
        const wingLobe = a < 0.25 ? 28 * Math.cos(a * 0.9) : 18 * Math.cos((a - 0.55) * 1.4);
        const span = Math.max(4, wingLobe * rFrac);
        const localX = side * span;
        const localY = Math.sin(a) * span * 0.88;

        // Flap wing around body spine
        const fx = localX * cosF;
        const fz = Math.abs(localX) * sinF;

        const isOuterEdge = ring === 4;
        samples.push({
          pos: { x: head.x + fx, y: head.y + localY, z: head.z + fz },
          char: wingGlyphs[gIdx % wingGlyphs.length],
          color: isOuterEdge
            ? { r: 255, g: 224, b: 122 }
            : ring === 3
              ? { r: 58, g: 198, b: 255 }
              : { r: 120, g: 238, b: 224 },
          alpha: isOuterEdge ? 0.96 : 0.88,
          size: isOuterEdge ? 8 : 7,
          isHead: true,
        });
        gIdx += 1;
      }
    }
  }

  // Luminous body spine
  for (let b = -2; b <= 2; b += 1) {
    samples.push({
      pos: { x: head.x, y: head.y + b * 4.5, z: head.z },
      char: b === 0 ? '*' : '|',
      color: { r: 255, g: 250, b: 225 },
      alpha: 1,
      size: 9,
      isHead: true,
    });
  }

  // Flowing ribbon stardust tail trailing behind in 3D space
  for (let i = 1; i <= trailCount; i += 1) {
    const lag = i * 0.035;
    const p = getPathPos(timeSec - lag);
    const frac = i / trailCount;
    const spiralR = frac * 14;
    const spiralAngle = i * 0.72 - timeSec * 4.2;

    samples.push({
      pos: {
        x: p.x + Math.cos(spiralAngle) * spiralR,
        y: p.y + Math.sin(spiralAngle) * spiralR * 0.7,
        z: p.z + Math.sin(spiralAngle * 0.8) * spiralR,
      },
      char: tokens[i % tokens.length],
      color:
        i % 3 === 0
          ? { r: 255, g: 218, b: 112 }
          : { r: 86, g: 204, b: 255 },
      alpha: Math.pow(1 - frac, 1.45) * 0.82,
      size: Math.max(6, Math.round(9 - frac * 3)),
      isHead: false,
    });
  }

  return samples;
}

export function computeAssemblyProgress(
  point: ScenePoint,
  buildProgress: number
): { opacity: number; popScale: number; yOffset: number } {
  const raw = smoothstep(point.revealStart, point.revealEnd, buildProgress);
  if (raw <= 0.001) {
    return { opacity: 0, popScale: 0, yOffset: 42 };
  }
  const eased = easeOutCubic(raw);
  const pop = point.layer === 'ornament' || point.layer === 'star' ? easeOutBack(raw, 1.35) : eased;
  return {
    opacity: eased,
    popScale: pop,
    yOffset: (1 - eased) * (point.layer === 'star' ? -36 : 28),
  };
}
