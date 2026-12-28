import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cameraZForPixelScale,
  CASE_BODY_WIDTH,
  DEG,
  evaluateChoreography,
  MeasuredLayout,
  quarticEaseOut,
  smootherstep,
  viewportToWorld,
} from './choreography';
import { DISC_ARTWORK_ORDER } from './content';

function createMockLayout(vw = 1440, vh = 900): MeasuredLayout {
  const heroHeight = vh * 2.6;
  const aboutTop = heroHeight;
  const discRowTop = aboutTop + 620;
  const bookletPinTop = aboutTop + 1350;
  const bookletPinHeight = vh * 2.4;
  const specPinTop = bookletPinTop + bookletPinHeight;
  const specPinHeight = vh * 4.5;
  const scrollHeight = specPinTop + specPinHeight + 100;

  return {
    vw,
    vh,
    scrollHeight,
    heroTop: 0,
    heroHeight,
    ctaBar: {
      left: 0,
      top: heroHeight - 72,
      width: vw,
      height: 72,
      cx: vw * 0.5,
      cy: heroHeight - 36,
    },
    discRowTop,
    discRowHeight: 110,
    discSlots: Array.from({ length: 5 }, (_, i) => {
      const colW = (vw - 64) / 5;
      const left = 32 + i * colW + colW - 60;
      return {
        left,
        top: discRowTop + 24,
        width: 52,
        height: 52,
        cx: left + 26,
        cy: discRowTop + 50,
      };
    }),
    bookletPinTop,
    bookletPinHeight,
    specPinTop,
    specPinHeight,
    specFBox: {
      left: vw * 0.52,
      top: specPinTop + 120,
      width: vw * 0.44,
      height: vh - 200,
      cx: vw * 0.74,
      cy: specPinTop + vh * 0.52,
    },
  };
}

test('disc artwork order matches specification (0-4: art1, art3, art2, art1, art2)', () => {
  assert.deepEqual(DISC_ARTWORK_ORDER, [
    'artwork1',
    'artwork3',
    'artwork2',
    'artwork1',
    'artwork2',
  ]);
});

test('smootherstep and quarticEaseOut obey boundary and monotonic properties', () => {
  assert.equal(smootherstep(0.2, 0.8, 0.1), 0);
  assert.ok(Math.abs(smootherstep(0.2, 0.8, 0.5) - 0.5) < 1e-12);
  assert.equal(smootherstep(0.2, 0.8, 0.9), 1);
  assert.equal(quarticEaseOut(0), 0);
  assert.equal(quarticEaseOut(1), 1);
  assert.ok(quarticEaseOut(0.5) > 0.9);
});

test('cameraZForPixelScale places 35 deg camera so 1 world unit == 1 CSS px', () => {
  const vh = 900;
  const z = cameraZForPixelScale(vh, 35);
  const projectedHeight = 2 * z * Math.tan((35 * DEG) / 2);
  assert.ok(Math.abs(projectedHeight - vh) < 1e-6);

  const worldCenter = viewportToWorld(720, 450, 1440, 900, 0);
  assert.deepEqual(worldCenter, { x: 0, y: 0, z: 0 });
});

test('hero choreography fans discs at h=0, stacks into open case, closes lid, and docks <= 180px on CTA bar', () => {
  const layout = createMockLayout();
  const heroTravel = layout.heroHeight - layout.vh;

  // h = 0: 5 discs fanned across 16%..100% growing in scale
  const start = evaluateChoreography(0, layout, false);
  assert.equal(start.phase, 'hero');
  assert.equal(start.heroDiscs.length, 5);
  for (let i = 0; i < 4; i++) {
    assert.ok(start.heroDiscs[i].pos.x < start.heroDiscs[i + 1].pos.x);
    assert.ok(start.heroDiscs[i].scale < start.heroDiscs[i + 1].scale);
  }

  // h = 0.75: all 5 discs seated inside open case before lid closes
  const stacked = evaluateChoreography(heroTravel * 0.75, layout, false);
  assert.ok(stacked.jewelCase.visible);
  assert.ok(stacked.jewelCase.lidAngle > 160 * DEG);
  assert.ok(stacked.heroDiscs.every((d) => d.inCase));

  // h = 1.0: lid closed, docked centered on CTA bar, case width <= 180px
  const docked = evaluateChoreography(heroTravel, layout, false);
  assert.equal(docked.jewelCase.lidAngle, 0);
  assert.ok(docked.jewelCase.scale * CASE_BODY_WIDTH <= 180.5);
  assert.ok(Math.abs(docked.jewelCase.pos.x) < 1);
});

test('booklet choreography spins 360 deg, opens to ~171 deg, and ejects discs top-first', () => {
  const layout = createMockLayout();
  const travel = layout.bookletPinHeight - layout.vh;

  // b = 0.74: lid open ~171 deg
  const openState = evaluateChoreography(layout.bookletPinTop + travel * 0.74, layout, false);
  assert.equal(openState.phase, 'booklet');
  assert.ok(openState.jewelCase.visible);
  assert.ok(Math.abs(openState.jewelCase.lidAngle - 171 * DEG) < 0.05);

  // b = 0.78: top disc (index 4) has begun ejecting while bottom disc (index 0) is still seated
  const ejectMid = evaluateChoreography(layout.bookletPinTop + travel * 0.78, layout, false);
  assert.equal(ejectMid.heroDiscs[4].inCase, false);
  assert.equal(ejectMid.heroDiscs[0].inCase, true);
});

test('spec choreography feeds discs sequentially into the stem slot of F', () => {
  const layout = createMockLayout();
  const travel = layout.specPinHeight - layout.vh;

  const mid = evaluateChoreography(layout.specPinTop + travel * 0.25, layout, false);
  assert.equal(mid.phase, 'spec');
  assert.equal(mid.letterF.visible, true);
  assert.equal(mid.specDiscs[0].visible, true);
  assert.equal(mid.specDiscs[1].visible, true);
  assert.equal(mid.specDiscs[4].visible, false);

  // Near end of disc 0 window (s = 0.34), disc 0 turns edge-on (~90 deg Y)
  const slotFeed = evaluateChoreography(layout.specPinTop + travel * 0.34, layout, false);
  assert.ok(slotFeed.specDiscs[0].rot.y > 80 * DEG);
});

test('phone scroll stacks discs, turns the case and releases the F with the tall spec table', () => {
  const layout = createMockLayout(320, 568);
  const hero = evaluateChoreography((layout.heroHeight - layout.vh) * 0.75, layout, false);
  assert.ok(hero.heroDiscs.every((disc) => disc.inCase));

  const turn = layout.bookletPinTop + (layout.bookletPinHeight - layout.vh) * 0.39;
  const booklet = evaluateChoreography(turn, layout, false);
  assert.ok(Math.abs(booklet.jewelCase.rot.y - Math.PI) < 0.01);
  assert.ok(Math.abs(booklet.jewelCase.pos.x) < 1);

  layout.specStageHeight = 760;
  const release = layout.specPinTop + layout.specPinHeight - layout.specStageHeight;
  const pinned = evaluateChoreography(release, layout, false);
  assert.equal(pinned.specProgress, 1);
  const exiting = evaluateChoreography(release + 80, layout, false);
  assert.equal(exiting.letterF.pos.y, pinned.letterF.pos.y + 80);
});

test('static fallback hides jewel case and 3D F while keeping hero scatter and seated mini discs', () => {
  const layout = createMockLayout(390, 844);
  const res = evaluateChoreography(0, layout, true);
  assert.equal(res.phase, 'static');
  assert.equal(res.jewelCase.visible, false);
  assert.equal(res.letterF.visible, false);
  assert.equal(res.heroDiscs.filter((d) => d.visible).length, 5);
});
