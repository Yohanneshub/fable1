export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TransformState {
  visible: boolean;
  pos: Vec3;
  rot: Vec3;
  scale: number;
  inCase?: boolean;
  caseStackIndex?: number;
}

export interface CaseTransformState {
  visible: boolean;
  pos: Vec3;
  rot: Vec3;
  scale: number;
  lidAngle: number; // radians, 0 = closed, ~3.05 = 175 deg open
}

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface MeasuredLayout {
  vw: number;
  vh: number;
  scrollHeight: number;
  heroTop: number;
  heroHeight: number;
  ctaBar: RectBox;
  discRowTop: number;
  discRowHeight: number;
  discSlots: RectBox[];
  bookletPinTop: number;
  bookletPinHeight: number;
  specPinTop: number;
  specPinHeight: number;
  specStageHeight?: number;
  specFBox: RectBox;
}

export interface SceneChoreographyOutput {
  phase: 'hero' | 'about' | 'booklet' | 'spec' | 'static';
  overallProgress: number;
  heroProgress: number;
  aboutProgress: number;
  bookletProgress: number;
  specProgress: number;
  heroDiscs: TransformState[];
  miniDiscs: TransformState[];
  specDiscs: TransformState[];
  jewelCase: CaseTransformState;
  letterF: {
    visible: boolean;
    pos: Vec3;
    scale: number;
    slotWorldX: number;
    slotWorldY: number;
  };
}

export const DEG = Math.PI / 180;
export const CASE_BODY_WIDTH = 2.36;
export const CASE_BODY_HEIGHT = 2.1;
export const DISC_STACK_STEP = 0.026;
export const HERO_DISC_FINISH = [0.51, 0.565, 0.625, 0.685, 0.745] as const;
export const HERO_DISC_START = [0.24, 0.305, 0.37, 0.435, 0.5] as const;
export const HERO_SCATTER_X = [0.16, 0.36, 0.56, 0.78, 1.0] as const;
export const HERO_SCATTER_DEPTH_SCALE = [1.02, 1.28, 1.58, 1.96, 2.45] as const;
export const SPEC_DISC_WINDOWS = [0.01, 0.17, 0.33, 0.49, 0.65] as const;
export const SPEC_DISC_DURATION = 0.35;

export function clamp(v: number, min = 0, max = 1): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function quarticEaseOut(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u * u;
}

export function cubicBezier1(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return (
    u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3
  );
}

export function cubicBezier3(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  return {
    x: cubicBezier1(p0.x, p1.x, p2.x, p3.x, t),
    y: cubicBezier1(p0.y, p1.y, p2.y, p3.y, t),
    z: cubicBezier1(p0.z, p1.z, p2.z, p3.z, t),
  };
}

/**
 * Returns camera Z distance so 1 Three.js world unit == 1 CSS pixel at z = 0.
 */
export function cameraZForPixelScale(vh: number, fovDeg = 35): number {
  const halfFovRad = (fovDeg * DEG) / 2;
  return vh / (2 * Math.tan(halfFovRad));
}

/**
 * Converts viewport CSS coordinates (top-left origin) into Three.js world coordinates (center origin, +Y up).
 */
export function viewportToWorld(vx: number, vy: number, vw: number, vh: number, z = 0): Vec3 {
  return {
    x: vx - vw * 0.5,
    y: vh * 0.5 - vy,
    z,
  };
}

export function computeSectionProgress(
  scrollY: number,
  pinTop: number,
  pinHeight: number,
  vh: number
): number {
  const travel = Math.max(1, pinHeight - vh);
  return clamp((scrollY - pinTop) / travel, 0, 1);
}

/**
 * Computes the world-space position of the jewel case hub in the tray (offset slightly right of spine).
 * In local case coordinates (before scale): hub center is at (+0.11, 0, -0.055 + stackIndex * DISC_STACK_STEP).
 */
export function caseLocalToWorld(
  caseState: CaseTransformState,
  local: Vec3
): Vec3 {
  // Apply XYZ Euler rotation matching Three.js default Euler order 'XYZ'
  const sx = local.x * caseState.scale;
  const sy = local.y * caseState.scale;
  const sz = local.z * caseState.scale;

  const cx = Math.cos(caseState.rot.x);
  const sinx = Math.sin(caseState.rot.x);
  const cy = Math.cos(caseState.rot.y);
  const siny = Math.sin(caseState.rot.y);
  const cz = Math.cos(caseState.rot.z);
  const sinz = Math.sin(caseState.rot.z);

  // Rotate X
  const y1 = sy * cx - sz * sinx;
  const z1 = sy * sinx + sz * cx;
  const x1 = sx;

  // Rotate Y
  const x2 = x1 * cy + z1 * siny;
  const z2 = -x1 * siny + z1 * cy;
  const y2 = y1;

  // Rotate Z
  const x3 = x2 * cz - y2 * sinz;
  const y3 = x2 * sinz + y2 * cz;
  const z3 = z2;

  return {
    x: caseState.pos.x + x3,
    y: caseState.pos.y + y3,
    z: caseState.pos.z + z3,
  };
}

function hiddenTransform(): TransformState {
  return {
    visible: false,
    pos: { x: 0, y: -2000, z: 0 },
    rot: { x: 0, y: 0, z: 0 },
    scale: 1,
  };
}

export function evaluateChoreography(
  scrollY: number,
  layout: MeasuredLayout,
  staticFallback: boolean
): SceneChoreographyOutput {
  const { vw, vh } = layout;
  const maxScroll = Math.max(1, layout.scrollHeight - vh);
  const overallProgress = clamp(scrollY / maxScroll, 0, 1);

  const baseDiscRadius = clamp(Math.min(vw * 0.115, vh * 0.17), 56, 136);
  const heroCaseScale = clamp(Math.min(vw * 0.115, vh * 0.17), 62, 132);

  // Static fallback for short screens or reduced motion:
  // discs stay as hero scatter scrolling away with the page, mini discs sit in cells, HTML F shown.
  if (staticFallback) {
    const compact = vw < 760 || vh <= 540;
    const scatterY = compact
      ? Math.min(Math.max(400, vh * 0.76), layout.ctaBar.top - 115)
      : vh * 0.86;
    const heroDiscs: TransformState[] = HERO_SCATTER_X.map((xf, i) => {
      const depthScale = HERO_SCATTER_DEPTH_SCALE[i] * (compact ? 0.68 : 1);
      const radius = baseDiscRadius * depthScale;
      const vx = vw * xf;
      const vy = scatterY - i * 0.012 * vh - scrollY;
      const pos = viewportToWorld(vx, vy, vw, vh, (i - 2) * 28);
      return {
        visible: vy > -radius * 2 && vy < vh + radius * 2,
        pos,
        rot: { x: 12 * DEG, y: -12 * DEG, z: -10 * DEG },
        scale: radius,
      };
    });

    const miniDiscs: TransformState[] = layout.discSlots.map((slot, i) => {
      const vy = slot.cy - scrollY;
      const radius = clamp(slot.width * 0.48, 20, 32);
      return {
        visible: vy > -120 && vy < vh + 120,
        pos: viewportToWorld(slot.cx, vy, vw, vh, 12),
        rot: { x: 10 * DEG, y: (i - 2) * 5 * DEG, z: -8 * DEG },
        scale: radius,
      };
    });

    return {
      phase: 'static',
      overallProgress,
      heroProgress: 0,
      aboutProgress: 1,
      bookletProgress: 0,
      specProgress: 0,
      heroDiscs,
      miniDiscs,
      specDiscs: Array.from({ length: 5 }, hiddenTransform),
      jewelCase: {
        visible: false,
        pos: { x: 0, y: -2000, z: 0 },
        rot: { x: 0, y: 0, z: 0 },
        scale: 1,
        lidAngle: 0,
      },
      letterF: {
        visible: false,
        pos: { x: 0, y: 0, z: 0 },
        scale: 1,
        slotWorldX: 0,
        slotWorldY: 0,
      },
    };
  }

  // Compute section scroll progresses
  const heroProgress = computeSectionProgress(
    scrollY,
    layout.heroTop,
    layout.heroHeight,
    vh
  );
  const bookletProgress = computeSectionProgress(
    scrollY,
    layout.bookletPinTop,
    layout.bookletPinHeight,
    vh
  );
  const portrait = vw < 760;
  const specStageHeight = layout.specStageHeight ?? vh;
  const specProgress = computeSectionProgress(
    scrollY,
    layout.specPinTop,
    layout.specPinHeight,
    specStageHeight
  );

  // About mini-disc progress: starts when disc row is ~1.15vh below top, settles when disc row reaches ~0.58vh
  const rowViewportY = layout.discRowTop - scrollY;
  const aboutProgress = clamp((vh * 1.15 - rowViewportY) / (vh * 0.62), 0, 1);

  // Determine active visibility regions
  const ctaViewportY = layout.ctaBar.cy - scrollY;
  const ctaViewportX = layout.ctaBar.cx;
  const bookletStageActive =
    scrollY >= layout.bookletPinTop - vh * 0.45 &&
    scrollY <= layout.bookletPinTop + layout.bookletPinHeight - vh * 0.15;
  const specStageActive =
    scrollY >= layout.specPinTop - vh * 0.55 &&
    scrollY <= layout.specPinTop + layout.specPinHeight + vh * 0.2;

  const heroCaseVisible = ctaViewportY > -240 && !bookletStageActive;

  // --- 5.1 HERO CHOREOGRAPHY ---
  const heroDiscs: TransformState[] = [];
  let jewelCase: CaseTransformState = {
    visible: false,
    pos: { x: 0, y: -2000, z: 0 },
    rot: { x: 0, y: 0, z: 0 },
    scale: heroCaseScale,
    lidAngle: 175 * DEG,
  };

  if (heroCaseVisible) {
    // 0 -> 0.3: case rises from below right to 65% across, 52% down with lid open (~175 deg)
    const riseT = smootherstep(0, 0.3, heroProgress);
    const closeT = smootherstep(0.755, 0.835, heroProgress);
    const dockT = smootherstep(0.82, 1.0, heroProgress);

    const caseStart = viewportToWorld(vw * 0.72, vh * 1.48, vw, vh, -60);
    const caseMid = viewportToWorld(vw * 0.65, vh * 0.52, vw, vh, 10);
    // Dock centered on the neon "Explore the set" bar
    const dockTarget = viewportToWorld(ctaViewportX, ctaViewportY, vw, vh, 40);

    let casePos: Vec3;
    if (heroProgress <= 0.82) {
      casePos = cubicBezier3(
        caseStart,
        { x: lerp(caseStart.x, caseMid.x, 0.35), y: lerp(caseStart.y, caseMid.y, 0.65), z: -40 },
        { x: caseMid.x + 28, y: caseMid.y - 35, z: 16 },
        caseMid,
        riseT
      );
    } else {
      casePos = cubicBezier3(
        caseMid,
        { x: lerp(caseMid.x, dockTarget.x, 0.3), y: caseMid.y + 40, z: 35 },
        { x: lerp(caseMid.x, dockTarget.x, 0.75), y: dockTarget.y + 70, z: 50 },
        dockTarget,
        dockT
      );
    }

    // Gentle rocking over journey: up to 20 deg / 34 deg / 12 deg on three axes, turning flat to camera on dock
    const rockWave = Math.sin(heroProgress * Math.PI * 1.35);
    const rockX = lerp(20 * DEG, 14 * DEG * rockWave + 8 * DEG, riseT);
    const rockY = lerp(-34 * DEG, -24 * DEG + 10 * DEG * Math.sin(heroProgress * Math.PI * 2), riseT);
    const rockZ = lerp(-12 * DEG, -8 * DEG * Math.cos(heroProgress * Math.PI * 1.6), riseT);

    const caseRot: Vec3 = {
      x: lerp(rockX, 0, dockT),
      y: lerp(rockY, 0, dockT),
      z: lerp(rockZ, 0, dockT),
    };

    // Scale shrinks so case ends at most 180px wide on the neon bar
    const maxDockScale = Math.min(180, vw * 0.42) / CASE_BODY_WIDTH;
    const dockScale = Math.min(heroCaseScale * 0.76, maxDockScale);
    const caseScale = lerp(heroCaseScale, dockScale, dockT);
    const lidAngle = lerp(175 * DEG, 0, closeT);

    jewelCase = {
      visible: heroProgress > 0.005 || riseT > 0.005,
      pos: casePos,
      rot: caseRot,
      scale: caseScale,
      lidAngle,
    };

    // 5 hero discs
    for (let i = 0; i < 5; i++) {
      const startH = HERO_DISC_START[i];
      const finishH = HERO_DISC_FINISH[i];
      const flyT = smootherstep(startH, finishH, heroProgress);

      const depthScale = HERO_SCATTER_DEPTH_SCALE[i];
      const startRadius = baseDiscRadius * depthScale * (portrait ? 0.68 : 1);
      const startX = vw * HERO_SCATTER_X[i];
      // Fan along bottom of viewport; scrolls gently before lifting
      const preScrollLift = heroProgress * vh * 0.14 * (1 - flyT);
      const startY = vh * ((portrait ? 0.76 : 0.86) - i * 0.014) - preScrollLift;
      const startZ = (i - 2) * 32;
      const p0 = viewportToWorld(startX, startY, vw, vh, startZ);

      // Hub destination in case local space (stacked 0.026 apart)
      const hubLocal: Vec3 = { x: 0.11, y: 0, z: -0.055 + i * DISC_STACK_STEP };
      const p3 = caseLocalToWorld(jewelCase, hubLocal);

      if (flyT >= 0.999) {
        // Seated inside the case on the hub (mirror side facing up after 180 deg flip)
        heroDiscs.push({
          visible: true,
          pos: p3,
          rot: { ...caseRot },
          scale: caseScale * 0.96,
          inCase: true,
          caseStackIndex: i,
        });
      } else {
        // Arc via cubic Bézier, flipping 180 deg to show mirror side and dropping onto hub
        const arcHeight = 140 + i * 34;
        const p1: Vec3 = {
          x: lerp(p0.x, p3.x, 0.32),
          y: Math.max(p0.y, p3.y) + arcHeight,
          z: Math.max(p0.z, p3.z) + 140,
        };
        const p2: Vec3 = {
          x: lerp(p0.x, p3.x, 0.78),
          y: p3.y + arcHeight * 0.55,
          z: p3.z + 110,
        };

        const pos = cubicBezier3(p0, p1, p2, p3, flyT);
        const startRot: Vec3 = { x: 12 * DEG, y: -12 * DEG, z: -10 * DEG };
        // Flip 180 deg around Y (or X) so mirror side shows while landing
        const targetRot: Vec3 = {
          x: caseRot.x,
          y: caseRot.y + Math.PI,
          z: caseRot.z,
        };
        const rot: Vec3 = {
          x: lerp(startRot.x, targetRot.x, flyT) + Math.sin(flyT * Math.PI) * 28 * DEG,
          y: lerp(startRot.y, targetRot.y, flyT),
          z: lerp(startRot.z, targetRot.z, flyT) + Math.sin(flyT * Math.PI) * 18 * DEG,
        };
        const scale = lerp(startRadius, caseScale * 0.96, flyT);

        heroDiscs.push({
          visible: true,
          pos,
          rot,
          scale,
          inCase: false,
        });
      }
    }
  } else {
    for (let i = 0; i < 5; i++) heroDiscs.push(hiddenTransform());
  }

  // --- 5.2 ABOUT: FIVE MINI DISCS ---
  // Center disc (index 2) lands first; outer ones follow
  const miniDiscs: TransformState[] = [];
  const aboutVisible = rowViewportY > -220 && rowViewportY < vh * 1.35;
  const centerOrderDelay = [0.22, 0.11, 0.0, 0.11, 0.22];

  for (let i = 0; i < 5; i++) {
    const slot = layout.discSlots[i];
    if (!aboutVisible || !slot) {
      miniDiscs.push(hiddenTransform());
      continue;
    }
    const d0 = centerOrderDelay[i];
    const t = smootherstep(d0, d0 + 0.72, aboutProgress);
    const targetVx = slot.cx;
    const targetVy = slot.cy - scrollY;
    const p3 = viewportToWorld(targetVx, targetVy, vw, vh, 24);
    const p0 = viewportToWorld(vw * 0.5 + (i - 2) * 34, vh * 1.18, vw, vh, 130);
    const p1: Vec3 = {
      x: lerp(p0.x, p3.x, 0.35),
      y: p0.y + 240,
      z: 180,
    };
    const p2: Vec3 = {
      x: lerp(p0.x, p3.x, 0.8),
      y: p3.y + 95,
      z: 80,
    };

    const pos = cubicBezier3(p0, p1, p2, p3, t);
    const startRadius = 56; // 112px wide -> radius 56
    const endRadius = clamp(slot.width * 0.48, 21, 32); // 42-64px wide
    const scale = lerp(startRadius, endRadius, t);

    // Tumble in flight, settle slightly tilted
    const tumble = (1 - t) * Math.PI * 1.65;
    const rot: Vec3 = {
      x: 12 * DEG + tumble * (i % 2 === 0 ? 1 : -1),
      y: (i - 2) * 6 * DEG + tumble * 0.8,
      z: -10 * DEG + (1 - t) * (i - 2) * 35 * DEG,
    };

    miniDiscs.push({
      visible: t > 0.01 && targetVy > -100 && targetVy < vh + 180,
      pos,
      rot,
      scale,
    });
  }

  // --- 5.3 BOOKLET CHOREOGRAPHY ---
  if (bookletStageActive) {
    const b = bookletProgress;
    const riseT = smootherstep(0, 0.2, b);
    const spinT = smootherstep(0.18, 0.6, b);
    const openT = smootherstep(0.6, 0.73, b);

    const targetWidthPx = Math.min(340, vw * (portrait ? 0.44 : 0.235), vh * 0.35);
    const fullScale = targetWidthPx / CASE_BODY_WIDTH;
    const settledScale = fullScale * 0.82;
    const exitScaleFade = smootherstep(0.95, 1.0, b);

    const startPos = viewportToWorld(vw * 0.42, vh * 1.45, vw, vh, -20);
    const centerPos = viewportToWorld(
      vw * (portrait ? 0.5 + openT * 0.16 : 0.42), vh * (portrait ? 0.5 : 0.58), vw, vh, 30
    );
    const pos = cubicBezier3(
      startPos,
      { x: startPos.x - 18, y: lerp(startPos.y, centerPos.y, 0.6), z: 0 },
      { x: centerPos.x + 12, y: centerPos.y - 25, z: 36 },
      centerPos,
      riseT
    );

    // Exit downward softly only when scrolling out of booklet pin
    const exitOut = clamp((scrollY - (layout.bookletPinTop + layout.bookletPinHeight - vh)) / (vh * 0.6), 0, 1);
    pos.y += exitOut * vh * 0.9;

    // 0.18 -> 0.6: full 360 deg turn about vertical axis with slight wobble
    const wobble = Math.sin(spinT * Math.PI * 2) * 8 * DEG * (1 - openT * 0.6);
    const rot: Vec3 = {
      x: lerp(14 * DEG, 10 * DEG, riseT) + wobble * 0.75 + openT * 10 * DEG,
      y: spinT * Math.PI * 2 + openT * -18 * DEG,
      z: Math.sin(spinT * Math.PI) * 6 * DEG - openT * 5 * DEG,
    };

    const scale = lerp(fullScale * 0.65, fullScale, riseT) * lerp(1, 0.82, openT) * (1 - exitScaleFade * 0.04);
    const lidAngle = lerp(0, 171 * DEG, openT);

    jewelCase = {
      visible: true,
      pos,
      rot,
      scale,
      lidAngle,
    };

    // 0.7 -> 1: discs leave top-first (index 4 down to 0)
    // Discs inside case stay seated until their eject window
    for (let i = 0; i < 5; i++) {
      const ejectOrder = 4 - i; // 4 leaves first, 0 leaves last
      const winStart = 0.7 + ejectOrder * 0.048;
      const winEnd = winStart + 0.105;
      const ejectT = smootherstep(winStart, winEnd, b);

      const hubLocal: Vec3 = { x: 0.11, y: 0, z: -0.055 + i * DISC_STACK_STEP };
      const hubWorld = caseLocalToWorld(jewelCase, hubLocal);

      if (ejectT <= 0.001) {
        heroDiscs[i] = {
          visible: true,
          pos: hubWorld,
          rot: { ...rot },
          scale: scale * 0.96,
          inCase: true,
          caseStackIndex: i,
        };
      } else {
        // Lift off hub (first 25%), then sweep along curve out past left edge
        const leftExit = viewportToWorld(-vw * 0.25, vh * (0.42 + (i - 2) * 0.06), vw, vh, 120);
        const p1: Vec3 = {
          x: hubWorld.x + 25,
          y: hubWorld.y + 110,
          z: hubWorld.z + 180,
        };
        const p2: Vec3 = {
          x: lerp(hubWorld.x, leftExit.x, 0.55),
          y: hubWorld.y + 140 - ejectOrder * 22,
          z: 160,
        };

        const dPos = cubicBezier3(hubWorld, p1, p2, leftExit, ejectT);
        heroDiscs[i] = {
          visible: ejectT < 0.995,
          pos: dPos,
          rot: {
            x: rot.x + ejectT * 26 * DEG,
            y: rot.y + Math.PI + ejectT * Math.PI * 1.4,
            z: rot.z - ejectT * 32 * DEG,
          },
          scale: scale * 0.96 * lerp(1, 1.15, ejectT),
          inCase: false,
        };
      }
    }
  }

  // --- 5.4 SPEC CHOREOGRAPHY ---
  const specDiscs: TransformState[] = [];
  const fBoxCenterVx = layout.specFBox.cx;
  // During sticky pin, specFBox is measured relative to viewport or document
  let fViewportY: number;
  if (scrollY < layout.specPinTop) {
    fViewportY = layout.specFBox.cy - scrollY;
  } else if (scrollY <= layout.specPinTop + layout.specPinHeight - specStageHeight) {
    fViewportY = layout.specFBox.cy - layout.specPinTop;
  } else {
    fViewportY =
      layout.specFBox.cy -
      layout.specPinTop -
      (scrollY - (layout.specPinTop + layout.specPinHeight - specStageHeight));
  }

  const fHeightPx = clamp(Math.min(vw * 0.34, vh * 0.62), 180, 520);
  const fWorld = viewportToWorld(fBoxCenterVx, fViewportY, vw, vh, 0);
  // Thin vertical slot in the stem of the F (left stem center is at local x = -0.175 * fHeightPx)
  const slotWorldX = fWorld.x - fHeightPx * 0.175;
  const slotWorldY = fWorld.y + fHeightPx * 0.02;

  const letterF = {
    visible: specStageActive && fViewportY > -fHeightPx && fViewportY < vh + fHeightPx,
    pos: fWorld,
    scale: fHeightPx,
    slotWorldX,
    slotWorldY,
  };

  const specBaseRadius = clamp(Math.min(vw * 0.09, vh * 0.135), 54, 112);

  for (let i = 0; i < 5; i++) {
    const wStart = SPEC_DISC_WINDOWS[i];
    const wEnd = wStart + SPEC_DISC_DURATION;
    if (!specStageActive || specProgress < wStart || specProgress > wEnd) {
      specDiscs.push(hiddenTransform());
      continue;
    }

    const u = clamp((specProgress - wStart) / SPEC_DISC_DURATION, 0, 1);

    // Phase A (0 -> 0.55): enters from lower left, swells to 1.65x while curving across screen label-up
    // Phase B (0.55 -> 1.0): shrinks to 0.65x, turns edge-on to camera, aligns dead-center on stem slot and slides inside
    const pStart = viewportToWorld(-vw * 0.12, vh * 1.12, vw, vh, 120);
    const pMid = viewportToWorld(vw * 0.36, vh * 0.44, vw, vh, 190);
    const pPreSlot: Vec3 = { x: slotWorldX, y: slotWorldY, z: 95 };
    const pInsideSlot: Vec3 = { x: slotWorldX, y: slotWorldY, z: -70 };

    let pos: Vec3;
    let rot: Vec3;
    let scaleMult: number;
    let visible = true;

    if (u <= 0.55) {
      const t = smootherstep(0, 0.55, u);
      pos = cubicBezier3(
        pStart,
        { x: lerp(pStart.x, pMid.x, 0.35), y: lerp(pStart.y, pMid.y, 0.25), z: 160 },
        { x: lerp(pStart.x, pMid.x, 0.72), y: pMid.y - 40, z: 210 },
        pMid,
        t
      );
      // Swell up to 1.65x label-up
      scaleMult = lerp(0.9, 1.65, t);
      rot = {
        x: lerp(26 * DEG, 10 * DEG, t),
        y: lerp(-22 * DEG, 12 * DEG, t),
        z: lerp(-18 * DEG, 8 * DEG, t),
      };
    } else if (u <= 0.82) {
      const t = smootherstep(0.55, 0.82, u);
      pos = cubicBezier3(
        pMid,
        { x: lerp(pMid.x, pPreSlot.x, 0.52), y: pMid.y + 42, z: 165 },
        { x: pPreSlot.x - 16, y: pPreSlot.y + 10, z: 125 },
        pPreSlot,
        t
      );
      // Shrink to 0.65x and turn edge-on (y -> 90 deg)
      scaleMult = lerp(1.65, 0.65, t);
      rot = {
        x: lerp(10 * DEG, 0, t),
        y: lerp(12 * DEG, 90 * DEG, t),
        z: lerp(8 * DEG, 0, t),
      };
    } else {
      const t = smootherstep(0.82, 1.0, u);
      pos = {
        x: slotWorldX,
        y: slotWorldY,
        z: lerp(pPreSlot.z, pInsideSlot.z, t),
      };
      scaleMult = lerp(0.65, 0.58, t);
      rot = { x: 0, y: 90 * DEG, z: 0 };
      if (t > 0.86) visible = false;
    }

    specDiscs.push({
      visible,
      pos,
      rot,
      scale: specBaseRadius * scaleMult,
    });
  }

  let phase: SceneChoreographyOutput['phase'] = 'hero';
  if (specStageActive && specProgress > 0) phase = 'spec';
  else if (bookletStageActive) phase = 'booklet';
  else if (aboutVisible && heroProgress >= 0.99) phase = 'about';

  return {
    phase,
    overallProgress,
    heroProgress,
    aboutProgress,
    bookletProgress,
    specProgress,
    heroDiscs,
    miniDiscs,
    specDiscs,
    jewelCase,
    letterF,
  };
}
