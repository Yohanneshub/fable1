import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildParticlesFromColumns,
  displacementToColor,
  generateScatteredColumns,
  Shockwave,
  stepFieldParticles,
} from './textField';
import { HERO_SOURCE_TEXT } from './content';

test('generateScatteredColumns is deterministic for a given seed and differs across seeds', () => {
  const a = generateScatteredColumns(HERO_SOURCE_TEXT, 3, 4, 30, 12);
  const b = generateScatteredColumns(HERO_SOURCE_TEXT, 3, 4, 30, 12);
  const c = generateScatteredColumns(HERO_SOURCE_TEXT, 7, 4, 30, 12);

  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, 4);
  assert.equal(a[0].lines.length, 12);
});

test('displacementToColor maps rest -> 17% chalk -> 45% chalk -> 65% neon -> solid neon', () => {
  assert.equal(displacementToColor(0), 'rgba(241, 241, 238, 0.17)');
  assert.equal(displacementToColor(4), 'rgba(241, 241, 238, 0.45)');
  assert.equal(displacementToColor(12), 'rgba(0, 255, 31, 0.65)');
  assert.equal(displacementToColor(25), 'rgba(0, 255, 31, 1)');
});

test('stepFieldParticles pushes particles radially from pointer, reacts to shockwave, and sleeps at rest', () => {
  const cols = generateScatteredColumns(HERO_SOURCE_TEXT, 3, 2, 24, 6);
  const particles = buildParticlesFromColumns(cols, 600, 20, 32, 8, 22);
  assert.ok(particles.length > 20);

  // At rest with inactive pointer -> returns false (sleeps)
  const awakeAtRest = stepFieldParticles(particles, { x: 0, y: 0, active: false }, []);
  assert.equal(awakeAtRest, false);

  // Move pointer near first particle -> pushes it away
  const target = particles[0];
  const awakeHover = stepFieldParticles(
    particles,
    { x: target.homeX - 10, y: target.homeY, active: true },
    []
  );
  assert.equal(awakeHover, true);
  assert.ok(target.x > target.homeX);

  // Shockwave creates stronger displacement and decays to rest
  const shockwaves: Shockwave[] = [{ x: target.homeX - 20, y: target.homeY, strength: 1 }];
  stepFieldParticles(particles, { x: 0, y: 0, active: false }, shockwaves);
  assert.ok(shockwaves[0].strength < 1);

  // Step enough frames without pointer until simulation settles back to sleep
  let stillAwake = true;
  for (let i = 0; i < 300; i++) {
    stillAwake = stepFieldParticles(particles, { x: 0, y: 0, active: false }, shockwaves);
    if (!stillAwake) break;
  }
  assert.equal(stillAwake, false);
  assert.equal(target.x, target.homeX);
  assert.equal(target.y, target.homeY);
});
