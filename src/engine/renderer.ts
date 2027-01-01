import {
  KEY_LIGHT,
  FILL_LIGHT,
  RIM_LIGHT,
  RGB,
  clamp,
  easeOutBack,
  easeOutCubic,
  rgbToCss,
  smoothstep,
} from './math3d';
import { FireworkParticle, FireworkRocket } from './fireworks';
import {
  FloatingWord,
  PointLayer,
  ScenePoint,
  SnowParticle,
  sampleCometPoints,
} from './treeScene';

export interface RenderOptions {
  width: number;
  height: number;
  timeSec: number;
  buildProgress: number; // 0..1 tree assembly
  yaw: number;
  pitch: number;
  zoom?: number;
  centerYRatio?: number;
  pulseBoost?: number; // optional beat/click highlight boost (0..1)
  treePoints: ScenePoint[];
  floatingWords: FloatingWord[];
  snow: SnowParticle[];
  fireworks: FireworkParticle[];
  rockets?: FireworkRocket[];
}

interface OverlayItem {
  sx: number;
  sy: number;
  depth: number;
  text: string;
  sizePx: number;
  color: RGB;
  alpha: number;
  bold: boolean;
}

// Crisp, legible monospace font buckets tuned for lush high-detail silhouette without overlapping mud
const FONT_BUCKETS_MOBILE = [8, 9, 10, 12];
const FONT_BUCKETS_DESKTOP = [8, 9, 11, 13];

const FONT_STR_NORMAL_MOBILE = FONT_BUCKETS_MOBILE.map(
  (s) => `500 ${s}px "JetBrains Mono", monospace`
);
const FONT_STR_BOLD_MOBILE = FONT_BUCKETS_MOBILE.map(
  (s) => `700 ${s}px "JetBrains Mono", monospace`
);
const FONT_STR_NORMAL_DESKTOP = FONT_BUCKETS_DESKTOP.map(
  (s) => `500 ${s}px "JetBrains Mono", monospace`
);
const FONT_STR_BOLD_DESKTOP = FONT_BUCKETS_DESKTOP.map(
  (s) => `700 ${s}px "JetBrains Mono", monospace`
);

// Reusable screen-space Z-buffer & flat cell pools (zero per-frame heap allocations!)
const MAX_ACTIVE_CELLS = 16384;
let zBufSize = 0;
let zDepthBuf = new Float32Array(0);
let zSlotBuf = new Int32Array(0);
const touchedCells = new Int32Array(MAX_ACTIVE_CELLS);

// Winning glyph data per unique screen cell (1 crisp non-overlapping glyph per cell)
const cellSx = new Int16Array(MAX_ACTIVE_CELLS);
const cellSy = new Int16Array(MAX_ACTIVE_CELLS);
const cellChar: string[] = new Array(MAX_ACTIVE_CELLS);
const cellColorKey = new Int32Array(MAX_ACTIVE_CELLS);
const cellBucket = new Uint8Array(MAX_ACTIVE_CELLS);
const cellDepth = new Float32Array(MAX_ACTIVE_CELLS);

// 8 font buckets (4 sizes x normal/bold) -> eliminates ~4,500 ctx.font pipeline flushes per frame
const BUCKET_COUNT = 8;
const bucketHead = new Int32Array(BUCKET_COUNT);
const slotNext = new Int32Array(MAX_ACTIVE_CELLS);

// Cached opaque RGB strings (pre-multiplied over pure #000000 void black -> zero CSS parse churn)
const rgbCache = new Map<number, string>();

function getQuantizedRgb(r: number, g: number, b: number): number {
  // Quantize to 6-bit (step 4) -> 262k possible keys, ~120 unique colors per frame cached permanently
  const qr = (r & 0xfc) << 16;
  const qg = (g & 0xfc) << 8;
  const qb = b & 0xfc;
  return qr | qg | qb;
}

function getCachedRgbCss(key: number): string {
  let css = rgbCache.get(key);
  if (css === undefined) {
    const r = (key >>> 16) & 0xff;
    const g = (key >>> 8) & 0xff;
    const b = key & 0xff;
    css = `rgb(${r},${g},${b})`;
    if (rgbCache.size < 4096) {
      rgbCache.set(key, css);
    }
  }
  return css;
}

function ensureZBuffer(totalCells: number): void {
  if (totalCells > zBufSize) {
    zBufSize = totalCells;
    zDepthBuf = new Float32Array(totalCells);
    zSlotBuf = new Int32Array(totalCells);
    zDepthBuf.fill(1e9);
    zSlotBuf.fill(-1);
  }
}

function quantizeBucketIndex(px: number, buckets: readonly number[]): number {
  let bestIdx = 0;
  let bestDiff = Math.abs(px - buckets[0]);
  for (let i = 1; i < buckets.length; i += 1) {
    const diff = Math.abs(px - buckets[i]);
    if (diff < bestDiff) {
      bestIdx = i;
      bestDiff = diff;
    }
  }
  return bestIdx;
}

function getLayerDepthBias(layer: PointLayer): number {
  switch (layer) {
    case 'star':
      return -28;
    case 'ornament':
      return -20;
    case 'garland':
      return -14;
    case 'snowTip':
      return -7;
    default:
      return 0;
  }
}

export function renderAsciiScene(
  ctx: CanvasRenderingContext2D,
  opts: RenderOptions
): void {
  const {
    width,
    height,
    timeSec,
    buildProgress,
    yaw,
    pitch,
    zoom = 1,
    centerYRatio = 0.51,
    pulseBoost = 0,
    treePoints,
    floatingWords,
    snow,
    fireworks,
    rockets = [],
  } = opts;

  // Pure void black background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const isNarrow = width < 640;
  const minDim = Math.min(width, height);
  const scaleFactor = clamp((minDim / 720) * zoom, 0.55, 1.85);
  const camZ = 920;
  const focal = 940 * scaleFactor;
  const cx = width * 0.5;
  const cy = height * centerYRatio;

  // Precompute rotation trig ONCE per frame (zero object allocations in hot loop)
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch);
  const sinX = Math.sin(pitch);

  const starSpin = timeSec * 0.95;
  const cosS = Math.cos(starSpin);
  const sinS = Math.sin(starSpin);

  const keyX = KEY_LIGHT.x;
  const keyY = KEY_LIGHT.y;
  const keyZ = KEY_LIGHT.z;
  const fillX = FILL_LIGHT.x;
  const fillY = FILL_LIGHT.y;
  const fillZ = FILL_LIGHT.z;
  const rimX = RIM_LIGHT.x;
  const rimY = RIM_LIGHT.y;
  const rimZ = RIM_LIGHT.z;

  const fontBuckets = isNarrow ? FONT_BUCKETS_MOBILE : FONT_BUCKETS_DESKTOP;
  const fontNormal = isNarrow ? FONT_STR_NORMAL_MOBILE : FONT_STR_NORMAL_DESKTOP;
  const fontBold = isNarrow ? FONT_STR_BOLD_MOBILE : FONT_STR_BOLD_DESKTOP;

  // -------------------------------------------------------------------------
  // 1. BACKGROUND AMBIENT LAYER (Snow + Floating Vocabulary Words)
  //    Faded cleanly out of top-left header zone so recipient wishes stay crisp
  // -------------------------------------------------------------------------
  const bgList: OverlayItem[] = [];
  const headerSafeY = isNarrow ? 155 : 130;

  for (let i = 0; i < snow.length; i += 1) {
    const s = snow[i];
    const wy0 = ((s.y + timeSec * s.fallSpeed + 390) % 780) - 390;
    const wx0 = s.x + Math.sin(timeSec * s.swaySpeed + s.phase) * s.swayAmp;
    const wz0 = s.z;

    const ryX = wx0 * cosY + wz0 * sinY;
    const ryZ = -wx0 * sinY + wz0 * cosY;
    const wy = wy0 * cosX - ryZ * sinX;
    const wz = wy0 * sinX + ryZ * cosX;
    const dz = camZ - wz;
    if (dz <= 25) continue;

    const sc = focal / dz;
    const sx = cx + ryX * sc;
    const sy = cy + wy * sc;
    if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

    const depthAlpha = clamp(1.25 - dz / 1280, 0.14, 1);
    const headerMask = sy < headerSafeY ? clamp((sy - 30) / (headerSafeY - 30), 0.15, 1) : 1;
    bgList.push({
      sx,
      sy,
      depth: dz,
      text: s.char,
      sizePx: fontBuckets[quantizeBucketIndex(9.5 * sc, fontBuckets)],
      color: { r: 206, g: 230, b: 252 },
      alpha: s.alpha * depthAlpha * headerMask,
      bold: false,
    });
  }

  for (let i = 0; i < floatingWords.length; i += 1) {
    const fw = floatingWords[i];
    const wx0 =
      fw.basePos.x +
      Math.cos(timeSec * fw.driftSpeed * 0.7 + fw.phase) * (fw.driftAmp * 0.65);
    const wy0 = fw.basePos.y + Math.sin(timeSec * fw.driftSpeed + fw.phase) * fw.driftAmp;
    const wz0 = fw.basePos.z;

    const ryX = wx0 * cosY + wz0 * sinY;
    const ryZ = -wx0 * sinY + wz0 * cosY;
    const wy = wy0 * cosX - ryZ * sinX;
    const wz = wy0 * sinX + ryZ * cosX;
    const dz = camZ - wz;
    if (dz <= 25) continue;

    const sc = focal / dz;
    const sx = cx + ryX * sc;
    const sy = cy + wy * sc;
    if (sx < -80 || sx > width + 80 || sy < -30 || sy > height + 30) continue;

    // Never collide floating words over the personal greeting headline & wish message
    if (sy < headerSafeY && sx < Math.min(width * 0.85, 440)) continue;

    const depthFade = clamp(1.2 - dz / 1300, 0.14, 0.85);
    const breathe = 0.78 + 0.22 * Math.sin(timeSec * 1.4 + fw.phase);
    bgList.push({
      sx,
      sy,
      depth: dz,
      text: fw.word,
      sizePx: fontBuckets[quantizeBucketIndex(fw.size * sc * 0.96, fontBuckets)],
      color: fw.tint,
      alpha: fw.alpha * depthFade * breathe,
      bold: false,
    });
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let lastFont = '';
  let lastFill = '';

  for (let i = 0; i < bgList.length; i += 1) {
    const item = bgList[i];
    if (item.alpha < 0.04) continue;
    const fStr = `500 ${item.sizePx}px "JetBrains Mono", monospace`;
    if (fStr !== lastFont) {
      ctx.font = fStr;
      lastFont = fStr;
    }
    const fill = rgbToCss(item.color, item.alpha);
    if (fill !== lastFill) {
      ctx.fillStyle = fill;
      lastFill = fill;
    }
    ctx.fillText(item.text, Math.round(item.sx), Math.round(item.sy));
  }

  // -------------------------------------------------------------------------
  // 2. RAZOR-SHARP Z-BUFFER CELL-DEDUPLICATED 3D TREE SCULPTURE
  //    Guarantees at most 1 front-most glyph per tight character cell:
  //    - High sculptural detail on trunk, boughs, garlands, ornaments & star
  //    - Zero overlapping letter mud on phones
  //    - <= 8 ctx.font switches per frame (locked 60FPS!)
  // -------------------------------------------------------------------------
  const cellW = isNarrow ? 5 : 6;
  const cellH = isNarrow ? 7 : 8;
  const cols = Math.ceil(width / cellW);
  const rows = Math.ceil(height / cellH);
  const totalCells = cols * rows;
  ensureZBuffer(totalCells);

  let activeCount = 0;

  if (buildProgress > 0.001) {
    const pulseAdd = pulseBoost * 0.24;
    const len = treePoints.length;

    for (let i = 0; i < len; i += 1) {
      const pt = treePoints[i];
      const raw = smoothstep(pt.revealStart, pt.revealEnd, buildProgress);
      if (raw <= 0.005) continue;

      const eased = easeOutCubic(raw);
      const isPopLayer = pt.layer === 'ornament' || pt.layer === 'star';
      const pop = isPopLayer ? easeOutBack(raw, 1.35) : eased;
      const yOffset = (1 - eased) * (pt.layer === 'star' ? -36 : 28);

      let px = pt.pos.x;
      const py = pt.pos.y;
      let pz = pt.pos.z;
      let nx = pt.normal.x;
      const ny = pt.normal.y;
      let nz = pt.normal.z;

      if (pt.layer === 'star') {
        const spx = px * cosS + pz * sinS;
        const spz = -px * sinS + pz * cosS;
        const snx = nx * cosS + nz * sinS;
        const snz = -nx * sinS + nz * cosS;
        px = spx;
        pz = spz;
        nx = snx;
        nz = snz;
      }

      // Rotate normal to camera space first so we can backface-cull early (huge mobile speedup!)
      const nRyX = nx * cosY + nz * sinY;
      const nRyZ = -nx * sinY + nz * cosY;
      const wny = ny * cosX - nRyZ * sinX;
      const wnz = ny * sinX + nRyZ * cosX;

      if (
        (pt.layer === 'pine' || pt.layer === 'trunk' || pt.layer === 'ornament') &&
        wnz < -0.22
      ) {
        continue;
      }

      const sway =
        pt.layer === 'pine' || pt.layer === 'snowTip'
          ? Math.sin(timeSec * 1.35 + pt.phase) * 1.5
          : 0;

      const ax = px * pop + sway;
      const ay = py + yOffset;
      const az = pz * pop;

      const ryX = ax * cosY + az * sinY;
      const ryZ = -ax * sinY + az * cosY;
      const wy = ay * cosX - ryZ * sinX;
      const wz = ay * sinX + ryZ * cosX;
      const dz = camZ - wz;
      if (dz <= 25) continue;

      const sc = focal / dz;
      const sx = cx + ryX * sc;
      const sy = cy + wy * sc;
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;

      const gx = (sx / cellW) | 0;
      const gy = (sy / cellH) | 0;
      const cellIdx = gy * cols + gx;
      const biasedDepth = dz + getLayerDepthBias(pt.layer);

      if (biasedDepth >= zDepthBuf[cellIdx]) {
        continue;
      }

      let slot = zSlotBuf[cellIdx];
      if (slot === -1) {
        if (activeCount >= MAX_ACTIVE_CELLS) continue;
        slot = activeCount;
        activeCount += 1;
        zSlotBuf[cellIdx] = slot;
        touchedCells[slot] = cellIdx;
      }
      zDepthBuf[cellIdx] = biasedDepth;

      // Travelling twinkle wave along garlands, ornaments, and crowning star
      let twinkle = 0;
      if (pt.layer === 'garland') {
        const sVal = Math.sin(timeSec * 3.8 - pt.phase);
        if (sVal > 0) twinkle = sVal * sVal * sVal * 0.55;
      } else if (pt.layer === 'star') {
        twinkle = (0.5 + 0.5 * Math.sin(timeSec * 4.5 + pt.phase)) * 0.48;
      } else if (pt.layer === 'ornament') {
        const sVal = Math.sin(timeSec * 2.4 + pt.phase);
        if (sVal > 0) twinkle = sVal * sVal * sVal * sVal * 0.38;
      }

      // Inline three-point studio lighting (zero heap allocation)
      const keyDot = nRyX * keyX + wny * keyY + wnz * keyZ;
      const fillDot = nRyX * fillX + wny * fillY + wnz * fillZ;
      const rimDot = nRyX * rimX + wny * rimY + wnz * rimZ;
      const key = keyDot > 0 ? keyDot : 0;
      const fill = fillDot > 0 ? fillDot : 0;
      const rim = rimDot > 0 ? rimDot * rimDot : 0;
      const trunkBoost = pt.layer === 'trunk' ? 0.16 : 0;
      const intensity = clamp(
        0.28 + key * 0.72 + fill * 0.28 + rim * 0.34 + pt.emissive + trunkBoost + twinkle + pulseAdd,
        0.26,
        1.45
      );

      const rimHighlight = pt.layer === 'snowTip' || pt.layer === 'star' ? 0.26 : 0.05;
      const alpha = eased * clamp(1.52 - dz / 1180, 0.56, 1);

      // Premultiply over pure #000000 black for ultra-fast opaque draw with zero blur
      const r = clamp(Math.round((pt.baseColor.r * intensity + rimHighlight * 46) * alpha), 0, 255);
      const g = clamp(Math.round((pt.baseColor.g * intensity + rimHighlight * 64) * alpha), 0, 255);
      const b = clamp(Math.round((pt.baseColor.b * intensity + rimHighlight * 86) * alpha), 0, 255);

      const baseFont = isNarrow
        ? pt.sizeTier === 3
          ? 11.2
          : pt.sizeTier === 2
            ? 9.8
            : 8.6
        : pt.sizeTier === 3
          ? 11.8
          : pt.sizeTier === 2
            ? 10.2
            : 8.8;

      const sizeIdx = quantizeBucketIndex(baseFont * sc, fontBuckets);
      const isBold =
        pt.layer === 'star' ||
        pt.layer === 'garland' ||
        pt.layer === 'ornament' ||
        twinkle > 0.3;

      // Gently pull toward cell center so adjacent cells stay evenly spaced while rotating smoothly
      const cellCenterX = gx * cellW + cellW * 0.5;
      const cellCenterY = gy * cellH + cellH * 0.5;
      cellSx[slot] = Math.round(sx * 0.45 + cellCenterX * 0.55);
      cellSy[slot] = Math.round(sy * 0.45 + cellCenterY * 0.55);
      cellChar[slot] = pt.char;
      cellColorKey[slot] = getQuantizedRgb(r, g, b);
      cellBucket[slot] = (isBold ? 4 : 0) + sizeIdx;
      cellDepth[slot] = dz;
    }
  }

  // Group surviving non-overlapping tree cells by font bucket (zero sort, <= 8 font switches!)
  bucketHead.fill(-1);
  for (let s = 0; s < activeCount; s += 1) {
    const bIdx = cellBucket[s];
    slotNext[s] = bucketHead[bIdx];
    bucketHead[bIdx] = s;
  }

  // Render tree buckets cleanly
  for (let bIdx = 0; bIdx < BUCKET_COUNT; bIdx += 1) {
    let slot = bucketHead[bIdx];
    if (slot === -1) continue;

    const isBold = bIdx >= 4;
    const sizeIdx = bIdx & 3;
    const fStr = isBold ? fontBold[sizeIdx] : fontNormal[sizeIdx];
    if (fStr !== lastFont) {
      ctx.font = fStr;
      lastFont = fStr;
    }

    while (slot !== -1) {
      const fill = getCachedRgbCss(cellColorKey[slot]);
      if (fill !== lastFill) {
        ctx.fillStyle = fill;
        lastFill = fill;
      }
      ctx.fillText(cellChar[slot], cellSx[slot], cellSy[slot]);
      slot = slotNext[slot];
    }
  }

  // Reset ONLY the touched Z-buffer cells (O(activeCount) instead of O(screen))
  for (let s = 0; s < activeCount; s += 1) {
    const cellIdx = touchedCells[s];
    zDepthBuf[cellIdx] = 1e9;
    zSlotBuf[cellIdx] = -1;
  }

  // -------------------------------------------------------------------------
  // 3. FOREGROUND DYNAMIC LAYER (Orbiting Frost-Moth + Rockets + Fireworks)
  // -------------------------------------------------------------------------
  const fgList: OverlayItem[] = [];

  const cometSamples = sampleCometPoints(timeSec);
  for (let i = 0; i < cometSamples.length; i += 1) {
    const c = cometSamples[i];
    const ryX = c.pos.x * cosY + c.pos.z * sinY;
    const ryZ = -c.pos.x * sinY + c.pos.z * cosY;
    const wy = c.pos.y * cosX - ryZ * sinX;
    const wz = c.pos.y * sinX + ryZ * cosX;
    const dz = camZ - wz;
    if (dz <= 25) continue;

    const sc = focal / dz;
    fgList.push({
      sx: cx + ryX * sc,
      sy: cy + wy * sc,
      depth: dz,
      text: c.char,
      sizePx: fontBuckets[quantizeBucketIndex((c.size + 1.5) * sc, fontBuckets)],
      color: c.color,
      alpha: c.alpha,
      bold: c.isHead,
    });
  }

  for (let i = 0; i < rockets.length; i += 1) {
    const r = rockets[i];
    const ryX = r.pos.x * cosY + r.pos.z * sinY;
    const ryZ = -r.pos.x * sinY + r.pos.z * cosY;
    const wy = r.pos.y * cosX - ryZ * sinX;
    const wz = r.pos.y * sinX + ryZ * cosX;
    const dz = camZ - wz;
    if (dz <= 25) continue;

    const sc = focal / dz;
    fgList.push({
      sx: cx + ryX * sc,
      sy: cy + wy * sc,
      depth: dz,
      text: '^',
      sizePx: fontBuckets[quantizeBucketIndex(13 * sc, fontBuckets)],
      color: { r: 255, g: 250, b: 224 },
      alpha: 0.96,
      bold: true,
    });
  }

  for (let i = 0; i < fireworks.length; i += 1) {
    const f = fireworks[i];
    const ryX = f.pos.x * cosY + f.pos.z * sinY;
    const ryZ = -f.pos.x * sinY + f.pos.z * cosY;
    const wy = f.pos.y * cosX - ryZ * sinX;
    const wz = f.pos.y * sinX + ryZ * cosX;
    const dz = camZ - wz;
    if (dz <= 25) continue;

    const sc = focal / dz;
    const lifeFrac = clamp(1 - f.age / f.life, 0, 1);
    const flicker = f.isSparkle
      ? 0.76 + 0.24 * Math.sin(f.age * 30 + i)
      : 0.9 + 0.1 * Math.sin(f.age * 18 + i);
    const baseAlpha = f.isCore
      ? Math.pow(lifeFrac, 0.5)
      : Math.pow(lifeFrac, 0.55) * flicker;

    fgList.push({
      sx: cx + ryX * sc,
      sy: cy + wy * sc,
      depth: dz,
      text: f.char,
      sizePx: fontBuckets[
        quantizeBucketIndex(f.size * sc * (0.9 + lifeFrac * 0.3), fontBuckets)
      ],
      color: f.color,
      alpha: clamp(baseAlpha, 0, 1),
      bold: f.isCore || f.isSparkle || lifeFrac > 0.35,
    });
  }

  if (fgList.length > 1) {
    fgList.sort((a, b) => b.depth - a.depth);
  }

  for (let i = 0; i < fgList.length; i += 1) {
    const item = fgList[i];
    if (item.alpha < 0.04) continue;
    const fStr = `${item.bold ? '700' : '500'} ${item.sizePx}px "JetBrains Mono", monospace`;
    if (fStr !== lastFont) {
      ctx.font = fStr;
      lastFont = fStr;
    }
    const fill = rgbToCss(item.color, item.alpha);
    if (fill !== lastFill) {
      ctx.fillStyle = fill;
      lastFill = fill;
    }
    ctx.fillText(item.text, Math.round(item.sx), Math.round(item.sy));
  }
}
