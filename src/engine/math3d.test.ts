import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeThreePointLighting,
  dot,
  easeOutBack,
  easeOutCubic,
  mulberry32,
  normalize,
  projectPoint,
  rotX,
  rotY,
  smoothstep,
} from './math3d';
import {
  computeAssemblyProgress,
  generateFloatingWords,
  generateSnow,
  generateTreeCloud,
  sampleCometPoints,
} from './treeScene';
import { FireworkSystem } from './fireworks';

test('mulberry32 produces identical deterministic sequence for identical seed', () => {
  const a = mulberry32(2027);
  const b = mulberry32(2027);
  for (let i = 0; i < 12; i += 1) {
    assert.equal(a(), b());
  }
});

test('rotY and rotX preserve 3D vector length (orthogonality)', () => {
  const v = { x: 120, y: -85, z: 64 };
  const originalLen = Math.hypot(v.x, v.y, v.z);
  const rotated = rotX(rotY(v, 1.23), -0.47);
  const rotatedLen = Math.hypot(rotated.x, rotated.y, rotated.z);
  assert.ok(Math.abs(originalLen - rotatedLen) < 1e-9);
});

test('projectPoint maps origin to camera center and culls behind-camera points', () => {
  const cam = { camZ: 900, focal: 900, cx: 540, cy: 600 };
  const center = projectPoint({ x: 0, y: 0, z: 0 }, cam);
  assert.equal(center.visible, true);
  assert.equal(center.sx, 540);
  assert.equal(center.sy, 600);
  assert.equal(center.scale, 1);

  const behind = projectPoint({ x: 10, y: 10, z: 890 }, cam);
  assert.equal(behind.visible, false);
});

test('easing and lighting functions stay within safe numeric bounds', () => {
  assert.equal(smoothstep(0.2, 0.8, 0.1), 0);
  assert.equal(smoothstep(0.2, 0.8, 0.9), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  assert.ok(easeOutBack(0.75) > 1);

  const nFront = normalize({ x: -0.5, y: -0.4, z: 0.75 });
  const nBack = normalize({ x: 0.5, y: 0.6, z: -0.7 });
  const litFront = computeThreePointLighting(nFront);
  const litBack = computeThreePointLighting(nBack);
  assert.ok(litFront > litBack);
  assert.ok(litFront <= 1.38 && litBack >= 0.16);
  assert.ok(Math.abs(dot(nFront, nFront) - 1) < 1e-9);
});

test('generateTreeCloud creates all structural New Year 2027 layers with valid finite normals', () => {
  const cloud = generateTreeCloud(20270101);
  assert.ok(cloud.length > 2000, `Expected dense tree cloud, got ${cloud.length}`);

  const layers = new Set(cloud.map((p) => p.layer));
  for (const expected of ['trunk', 'pine', 'snowTip', 'garland', 'ornament', 'star'] as const) {
    assert.ok(layers.has(expected), `Missing tree layer: ${expected}`);
  }

  for (const pt of cloud) {
    assert.ok(Number.isFinite(pt.pos.x) && Number.isFinite(pt.pos.y) && Number.isFinite(pt.pos.z));
    assert.ok(pt.char.length === 1);
    const nLen = Math.hypot(pt.normal.x, pt.normal.y, pt.normal.z);
    assert.ok(Math.abs(nLen - 1) < 1e-5);
  }

  const startState = computeAssemblyProgress(cloud[0], 0);
  const endState = computeAssemblyProgress(cloud[0], 1);
  assert.equal(startState.opacity, 0);
  assert.equal(endState.opacity, 1);
});

test('ambient words, snow, comet, and fireworks behave deterministically', () => {
  const words = generateFloatingWords(42);
  const snow = generateSnow(42, 60);
  const comet = sampleCometPoints(2.5);

  assert.ok(words.length > 20);
  assert.equal(snow.length, 60);
  assert.ok(comet.some((c) => c.isHead));
  assert.ok(comet.some((c) => !c.isHead));

  const fw = new FireworkSystem(99);
  fw.spawnBurst({ x: 0, y: -120, z: 0 }, 24);
  assert.equal(fw.particles.length, 6 + 24 * 3);

  fw.step(0.04);
  assert.equal(fw.particles.length, 6 + 24 * 3);

  // Advance past max lifetime (2.2s) and verify clean particle expiration
  for (let i = 0; i < 70; i += 1) {
    fw.step(0.04);
  }
  assert.equal(fw.particles.length, 0);

  // Verify rising rocket climbs and detonates into a burst
  fw.launchRocket({ x: 80, y: -160, z: -30 }, 1);
  assert.equal(fw.rockets.length, 1);
  let totalDetonations = 0;
  for (let i = 0; i < 40; i += 1) {
    totalDetonations += fw.step(0.04);
  }
  assert.equal(totalDetonations, 1);
  assert.equal(fw.rockets.length, 0);
  assert.ok(fw.particles.length > 40);
});
