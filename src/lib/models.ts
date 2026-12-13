import * as THREE from 'three';
import { CASE_BODY_HEIGHT, CASE_BODY_WIDTH } from './choreography';
import { ArtworkTexturePair } from './textures';

/**
 * Generates the procedural studio environment map:
 * four large bright panels in a dark grey room, converted via PMREMGenerator.
 */
export function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x18181b);

  // Dark grey studio enclosure walls
  const roomGeo = new THREE.BoxGeometry(26, 18, 26);
  const roomMat = new THREE.MeshBasicMaterial({
    color: 0x202024,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Four large bright studio softbox panels positioned so metallic silver discs gleam at all angles
  const panelMatStrong = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.0, 5.0, 5.2) });
  const panelMatMedium = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.8, 3.85, 4.0) });
  const panelMatWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 4.1, 3.95) });

  // Panel 1: Large overhead ceiling softbox
  const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), panelMatStrong);
  topPanel.position.set(0, 8.6, 2.0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Panel 2: Upper-left key light wall panel
  const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), panelMatWarm);
  leftPanel.position.set(-12.2, 2.5, 4.0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // Panel 3: Right rim softbox
  const rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), panelMatMedium);
  rightPanel.position.set(12.2, 1.5, 1.0);
  rightPanel.rotation.y = -Math.PI / 2;
  envScene.add(rightPanel);

  // Panel 4: Broad front studio softbox for bright gleaming mirror CD data reflections
  const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(16, 11), panelMatStrong);
  frontPanel.position.set(-1.5, 1.8, 12.2);
  frontPanel.rotation.y = Math.PI;
  envScene.add(frontPanel);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromScene(envScene, 0.04);

  // Dispose temporary studio geometry & materials
  roomGeo.dispose();
  roomMat.dispose();
  panelMatStrong.dispose();
  panelMatMedium.dispose();
  panelMatWarm.dispose();
  topPanel.geometry.dispose();
  leftPanel.geometry.dispose();
  rightPanel.geometry.dispose();
  frontPanel.geometry.dispose();
  pmrem.dispose();

  return envTarget.texture;
}

/**
 * Helper to create a RingGeometry whose UVs span [0,1]x[0,1] across the full unit circle
 * so square 1254x1254 artwork maps concentrically onto the disc face without radial distortion.
 */
function createPlanarRingGeometry(
  innerRadius: number,
  outerRadius: number,
  segments = 64
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x * 0.5 + 0.5, y * 0.5 + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a rounded rectangle THREE.Shape centered at (0,0).
 */
function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

export interface DiscMeshParts {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds one photoreal Compact Disc (radius 1 unit, thickness ~0.02):
 * - Metallic silver body with bevelled rim
 * - Clear polycarbonate hub with 0.125-radius center hole
 * - Printed label face (+Z): artwork color map + metalness map (black ink reads matte on mirrored silver; roughness 0.42)
 * - Iridescent mirror data side (-Z): iridescence 0.32, clearcoat 0.65
 * - Thin clear stacking rings near the hub
 * - Optional thin neon-green (#00ff1f) ring around the outer edge for Disc 5
 */
export function createDiscModel(
  artwork: ArtworkTexturePair,
  isFifthDisc: boolean,
  isSoftwareGl: boolean
): DiscMeshParts {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Metallic silver bevelled disc body (Lathe rotated so axis is Z)
  const rimPoints = [
    new THREE.Vector2(0.28, -0.009),
    new THREE.Vector2(0.985, -0.009),
    new THREE.Vector2(1.0, -0.005),
    new THREE.Vector2(1.0, 0.005),
    new THREE.Vector2(0.985, 0.009),
    new THREE.Vector2(0.28, 0.009),
  ];
  const bodyGeo = new THREE.LatheGeometry(rimPoints, 64);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9dce2,
    metalness: 0.94,
    roughness: 0.18,
  });
  geometries.push(bodyGeo);
  materials.push(bodyMat);
  group.add(new THREE.Mesh(bodyGeo, bodyMat));

  // 2. Clear polycarbonate hub (hole radius 0.125 -> inner rim 0.285)
  const hubPoints = [
    new THREE.Vector2(0.125, -0.01),
    new THREE.Vector2(0.285, -0.01),
    new THREE.Vector2(0.285, 0.01),
    new THREE.Vector2(0.125, 0.01),
    new THREE.Vector2(0.125, -0.01),
  ];
  const hubGeo = new THREE.LatheGeometry(hubPoints, 48);
  hubGeo.rotateX(Math.PI / 2);
  const hubMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.02,
    roughness: 0.12,
    ior: 1.49,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.9,
    thickness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.92,
  });
  geometries.push(hubGeo);
  materials.push(hubMat);
  group.add(new THREE.Mesh(hubGeo, hubMat));

  // 3. Printed label face (+Z) — artwork also drives metalness so black ink reads matte on mirrored silver
  const labelGeo = createPlanarRingGeometry(0.28, 0.985, 64);
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: artwork.colorMap,
    metalnessMap: artwork.metalnessMap,
    metalness: 0.85,
    roughness: 0.42,
    envMapIntensity: 1.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  artwork.onSwap(({ colorMap, metalnessMap }) => {
    labelMat.map = colorMap;
    labelMat.metalnessMap = metalnessMap;
    labelMat.needsUpdate = true;
  });
  geometries.push(labelGeo);
  materials.push(labelMat);
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.z = 0.0102;
  group.add(labelMesh);

  // 4. Iridescent mirror data side (-Z)
  const dataGeo = createPlanarRingGeometry(0.28, 0.985, 64);
  dataGeo.rotateY(Math.PI);
  const dataMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6ecf5,
    metalness: 0.92,
    roughness: 0.14,
    envMapIntensity: 1.45,
    iridescence: 0.32,
    iridescenceIOR: 1.42,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 540,
    clearcoat: 0.65,
    clearcoatRoughness: 0.09,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  geometries.push(dataGeo);
  materials.push(dataMat);
  const dataMesh = new THREE.Mesh(dataGeo, dataMat);
  dataMesh.position.z = -0.0102;
  group.add(dataMesh);

  // 5. Thin clear stacking rings near the hub (both faces)
  const ringGeo = new THREE.TorusGeometry(0.325, 0.0065, 8, 48);
  const ringMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 0.95,
    transparent: true,
    opacity: 0.48,
  });
  geometries.push(ringGeo);
  materials.push(ringMat);

  const frontRing = new THREE.Mesh(ringGeo, ringMat);
  frontRing.position.z = 0.012;
  group.add(frontRing);

  const backRing = new THREE.Mesh(ringGeo, ringMat);
  backRing.position.z = -0.012;
  group.add(backRing);

  // 6. Disc 5: thin neon-green (#00ff1f) ring around its outer edge
  if (isFifthDisc) {
    const neonGeo = new THREE.TorusGeometry(0.998, 0.014, 10, 64);
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x00ff1f,
      emissive: 0x00ff1f,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.1,
    });
    geometries.push(neonGeo);
    materials.push(neonMat);
    group.add(new THREE.Mesh(neonGeo, neonMat));
  }

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface JewelCaseParts {
  group: THREE.Group;
  lidPivot: THREE.Group;
  trayDiscAnchor: THREE.Group;
  dispose: () => void;
}

/**
 * Builds the 5-disc clear polycarbonate jewel case (rounded 2.36 x 2.1 body):
 * - Clear polycarbonate back/walls & lid (transmission 1 on GPU, ior 1.49, roughness 0.1-0.16, clearcoat 0.9)
 * - Smoky translucent inner tray with raised hub and 10 gripping teeth
 * - Left spine block with subtle ribs + two hinge pins
 * - Lid tabs + square paper booklet inside lid (artwork 2 outside, artwork 4 track-index inside)
 */
export function createJewelCaseModel(
  frontCoverArtwork: ArtworkTexturePair,
  insidePageArtwork: ArtworkTexturePair,
  isSoftwareGl: boolean
): JewelCaseParts {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const W = CASE_BODY_WIDTH; // 2.36
  const H = CASE_BODY_HEIGHT; // 2.1
  const trayDepth = 0.21;

  // Shared clear polycarbonate materials (tray & lid)
  const clearShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.0,
    roughness: 0.14,
    ior: 1.49,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    transmission: isSoftwareGl ? 0 : 1.0,
    thickness: 0.12,
    transparent: true,
    opacity: isSoftwareGl ? 0.24 : 1.0,
    depthWrite: false,
  });

  const clearLidMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7faff,
    metalness: 0.0,
    roughness: 0.1,
    ior: 1.49,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    transmission: isSoftwareGl ? 0 : 1.0,
    thickness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.2 : 1.0,
    depthWrite: false,
  });

  const smokyTrayMat = new THREE.MeshPhysicalMaterial({
    color: 0x262629,
    metalness: 0.08,
    roughness: 0.36,
    clearcoat: 0.45,
    transparent: true,
    opacity: 0.78,
  });

  const spineMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a1a1d,
    metalness: 0.1,
    roughness: 0.42,
    clearcoat: 0.4,
    transparent: true,
    opacity: 0.85,
  });

  materials.push(clearShellMat, clearLidMat, smokyTrayMat, spineMat);

  // 1. Clear outer back plate (rounded 2.36 x 2.1)
  const backShape = createRoundedRectShape(W, H, 0.05);
  const backPlateGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  backPlateGeo.translate(0, 0, -trayDepth / 2 - 0.025);
  geometries.push(backPlateGeo);
  const backPlate = new THREE.Mesh(backPlateGeo, clearShellMat);
  backPlate.renderOrder = 2;
  group.add(backPlate);

  // Clear outer perimeter walls (top, bottom, right)
  const topWallGeo = new THREE.BoxGeometry(W - 0.04, 0.036, trayDepth);
  const rightWallGeo = new THREE.BoxGeometry(0.036, H - 0.04, trayDepth);
  geometries.push(topWallGeo, rightWallGeo);

  const topWall = new THREE.Mesh(topWallGeo, clearShellMat);
  topWall.position.set(0, H / 2 - 0.018, 0);
  topWall.renderOrder = 3;
  group.add(topWall);

  const bottomWall = new THREE.Mesh(topWallGeo, clearShellMat);
  bottomWall.position.set(0, -H / 2 + 0.018, 0);
  bottomWall.renderOrder = 3;
  group.add(bottomWall);

  const rightWall = new THREE.Mesh(rightWallGeo, clearShellMat);
  rightWall.position.set(W / 2 - 0.018, 0, 0);
  rightWall.renderOrder = 3;
  group.add(rightWall);

  // 2. Spine block on the left
  const spineW = 0.22;
  const spineGeo = new THREE.BoxGeometry(spineW, H - 0.04, trayDepth);
  geometries.push(spineGeo);
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.position.set(-W / 2 + spineW / 2 + 0.01, 0, 0);
  group.add(spineMesh);

  // Subtle vertical grip grooves on spine
  const grooveGeo = new THREE.BoxGeometry(0.014, H - 0.16, 0.012);
  geometries.push(grooveGeo);
  for (let g = 0; g < 6; g++) {
    const groove = new THREE.Mesh(grooveGeo, clearShellMat);
    groove.position.set(-W / 2 + 0.05 + g * 0.026, 0, trayDepth / 2 + 0.002);
    group.add(groove);
  }

  // 3. Smoky translucent inner tray with circular recess, raised hub, and 10 gripping teeth
  const trayPlateShape = createRoundedRectShape(W - spineW - 0.06, H - 0.08, 0.03);
  const wellHole = new THREE.Path();
  wellHole.absarc(0, 0, 1.015, 0, Math.PI * 2, true);
  trayPlateShape.holes.push(wellHole);

  const traySurroundGeo = new THREE.ExtrudeGeometry(trayPlateShape, {
    depth: 0.13,
    bevelEnabled: false,
  });
  traySurroundGeo.translate(0.11, 0, -trayDepth / 2 + 0.01);
  geometries.push(traySurroundGeo);
  group.add(new THREE.Mesh(traySurroundGeo, smokyTrayMat));

  // Inner tray circular floor
  const trayFloorGeo = new THREE.CylinderGeometry(1.02, 1.02, 0.025, 48);
  trayFloorGeo.rotateX(Math.PI / 2);
  geometries.push(trayFloorGeo);
  const trayFloor = new THREE.Mesh(trayFloorGeo, smokyTrayMat);
  trayFloor.position.set(0.11, 0, -trayDepth / 2 + 0.02);
  group.add(trayFloor);

  // Raised central hub ring
  const hubBaseGeo = new THREE.CylinderGeometry(0.145, 0.16, 0.08, 24);
  hubBaseGeo.rotateX(Math.PI / 2);
  geometries.push(hubBaseGeo);
  const hubBase = new THREE.Mesh(hubBaseGeo, smokyTrayMat);
  hubBase.position.set(0.11, 0, -trayDepth / 2 + 0.055);
  group.add(hubBase);

  // Ten small gripping teeth arranged radially around the central hub
  const toothGeo = new THREE.BoxGeometry(0.024, 0.024, 0.14);
  geometries.push(toothGeo);
  for (let t = 0; t < 10; t++) {
    const angle = (t / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeo, smokyTrayMat);
    tooth.position.set(
      0.11 + Math.cos(angle) * 0.105,
      Math.sin(angle) * 0.105,
      -trayDepth / 2 + 0.11
    );
    tooth.rotation.z = angle;
    group.add(tooth);
  }

  // 4. Two hinge pins on left edge
  const pinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12);
  geometries.push(pinGeo);
  const pinTop = new THREE.Mesh(pinGeo, clearLidMat);
  pinTop.position.set(-W / 2 + 0.06, H / 2 - 0.1, trayDepth / 2);
  group.add(pinTop);

  const pinBot = new THREE.Mesh(pinGeo, clearLidMat);
  pinBot.position.set(-W / 2 + 0.06, -H / 2 + 0.1, trayDepth / 2);
  group.add(pinBot);

  // Anchor group for stacked discs seated inside the case
  const trayDiscAnchor = new THREE.Group();
  group.add(trayDiscAnchor);

  // 5. Swinging lid pivot group hinged on the left edge
  const hingeX = -W / 2 + 0.04;
  const hingeZ = trayDepth / 2 + 0.01;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(hingeX, 0, hingeZ);
  group.add(lidPivot);

  const lidOffsetX = W / 2 - 0.04;

  // Front clear lid plate
  const lidShape = createRoundedRectShape(W, H, 0.05);
  const lidPlateGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  lidPlateGeo.translate(lidOffsetX, 0, 0.005);
  geometries.push(lidPlateGeo);
  const lidPlate = new THREE.Mesh(lidPlateGeo, clearLidMat);
  lidPlate.renderOrder = 6;
  lidPivot.add(lidPlate);

  // Lid perimeter lip (top, bottom, right)
  const lidLipHGeo = new THREE.BoxGeometry(W - 0.06, 0.028, 0.05);
  const lidLipVGeo = new THREE.BoxGeometry(0.028, H - 0.06, 0.05);
  geometries.push(lidLipHGeo, lidLipVGeo);

  const lidTopLip = new THREE.Mesh(lidLipHGeo, clearLidMat);
  lidTopLip.position.set(lidOffsetX, H / 2 - 0.015, -0.012);
  lidTopLip.renderOrder = 6;
  lidPivot.add(lidTopLip);

  const lidBotLip = new THREE.Mesh(lidLipHGeo, clearLidMat);
  lidBotLip.position.set(lidOffsetX, -H / 2 + 0.015, -0.012);
  lidBotLip.renderOrder = 6;
  lidPivot.add(lidBotLip);

  const lidRightLip = new THREE.Mesh(lidLipVGeo, clearLidMat);
  lidRightLip.position.set(lidOffsetX + W / 2 - 0.015, 0, -0.012);
  lidRightLip.renderOrder = 6;
  lidPivot.add(lidRightLip);

  // Four small clear booklet retaining lid tabs
  const tabGeo = new THREE.BoxGeometry(0.11, 0.026, 0.034);
  geometries.push(tabGeo);
  const tabPositions: [number, number][] = [
    [lidOffsetX - 0.45, H / 2 - 0.05],
    [lidOffsetX + 0.55, H / 2 - 0.05],
    [lidOffsetX - 0.45, -H / 2 + 0.05],
    [lidOffsetX + 0.55, -H / 2 + 0.05],
  ];
  for (const [tx, ty] of tabPositions) {
    const tab = new THREE.Mesh(tabGeo, clearLidMat);
    tab.position.set(tx, ty, -0.016);
    tab.renderOrder = 7;
    lidPivot.add(tab);
  }

  // Square paper booklet tucked inside the lid:
  // Front face (+Z, seen through closed lid) = Artwork 2 (pinwheel)
  // Inside face (-Z, seen when lid swings open ~171-175 deg) = Artwork 4 (track-index sheet)
  const bookletSize = 1.96;
  const bookletCenterX = lidOffsetX + 0.1;

  const frontPageGeo = new THREE.PlaneGeometry(bookletSize, bookletSize);
  const frontPageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: frontCoverArtwork.colorMap,
    roughness: 0.78,
    metalness: 0.0,
  });
  frontCoverArtwork.onSwap(({ colorMap }) => {
    frontPageMat.map = colorMap;
    frontPageMat.needsUpdate = true;
  });
  geometries.push(frontPageGeo);
  materials.push(frontPageMat);
  const frontPage = new THREE.Mesh(frontPageGeo, frontPageMat);
  frontPage.position.set(bookletCenterX, 0, -0.004);
  frontPage.renderOrder = 4;
  lidPivot.add(frontPage);

  const insidePageGeo = new THREE.PlaneGeometry(bookletSize, bookletSize);
  insidePageGeo.rotateY(Math.PI);
  const insidePageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: insidePageArtwork.colorMap,
    roughness: 0.82,
    metalness: 0.0,
  });
  insidePageArtwork.onSwap(({ colorMap }) => {
    insidePageMat.map = colorMap;
    insidePageMat.needsUpdate = true;
  });
  geometries.push(insidePageGeo);
  materials.push(insidePageMat);
  const insidePage = new THREE.Mesh(insidePageGeo, insidePageMat);
  insidePage.position.set(bookletCenterX, 0, -0.014);
  insidePage.renderOrder = 4;
  lidPivot.add(insidePage);

  return {
    group,
    lidPivot,
    trayDiscAnchor,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface LetterFParts {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds the colossal flat black extruded letter "F" in normalized unit height (height = 1.0, width ~0.62)
 * with a thin vertical disc-receiving slot cut cleanly into its left stem so discs feed edge-first and disappear inside.
 */
export function createLetterFModel(): LetterFParts {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Flat ink black material matching the #0d0d0d HTML typography on neon green
  const flatBlackMat = new THREE.MeshBasicMaterial({
    color: 0x0d0d0d,
  });

  // Subtle dark graphite rim material inside the slot so the slot reads clearly against the black stem
  const slotLipMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d1b,
    roughness: 0.55,
    metalness: 0.25,
  });

  // Neon green occlusion mask behind the right side of the slot? No — discs move in -Z behind the F!
  // Since the F front face sits at z = +0.06 and is opaque solid #0d0d0d, once a disc slides into the slot
  // at x = -0.175 and travels to z < 0, the solid F geometry naturally occludes it cleanly!
  materials.push(flatBlackMat, slotLipMat);

  // Letter F geometry in normalized coordinates (y: -0.5..+0.5, x: -0.28..+0.30)
  // Left stem runs x: [-0.28, -0.07] (width 0.21)
  // Vertical slot centered at x = -0.175, width 0.026, y: [-0.22, +0.26]
  const fShape = new THREE.Shape();
  fShape.moveTo(-0.28, -0.5);
  fShape.lineTo(-0.07, -0.5);
  fShape.lineTo(-0.07, -0.04);
  fShape.lineTo(0.24, -0.04);
  fShape.lineTo(0.24, 0.13);
  fShape.lineTo(-0.07, 0.13);
  fShape.lineTo(-0.07, 0.33);
  fShape.lineTo(0.3, 0.33);
  fShape.lineTo(0.3, 0.5);
  fShape.lineTo(-0.28, 0.5);
  fShape.closePath();

  // Cut the thin vertical slot in the stem as a hole in the front F extrusion
  const slotHole = new THREE.Path();
  const sx0 = -0.188;
  const sx1 = -0.162;
  const sy0 = -0.22;
  const sy1 = 0.26;
  slotHole.moveTo(sx0, sy0);
  slotHole.lineTo(sx1, sy0);
  slotHole.lineTo(sx1, sy1);
  slotHole.lineTo(sx0, sy1);
  slotHole.closePath();
  fShape.holes.push(slotHole);

  const fGeo = new THREE.ExtrudeGeometry(fShape, {
    depth: 0.055,
    bevelEnabled: false,
  });
  fGeo.translate(0, 0, -0.02);
  geometries.push(fGeo);

  const fMesh = new THREE.Mesh(fGeo, flatBlackMat);
  fMesh.renderOrder = 8;
  group.add(fMesh);

  // Subtle thin slot edge frame so the vertical slot reads crisply against the matte black stem
  const slotEdgeGeo = new THREE.BoxGeometry(0.005, sy1 - sy0 + 0.008, 0.06);
  geometries.push(slotEdgeGeo);

  const leftLip = new THREE.Mesh(slotEdgeGeo, slotLipMat);
  leftLip.position.set(sx0 - 0.002, (sy0 + sy1) / 2, 0.008);
  leftLip.renderOrder = 9;
  group.add(leftLip);

  const rightLip = new THREE.Mesh(slotEdgeGeo, slotLipMat);
  rightLip.position.set(sx1 + 0.002, (sy0 + sy1) / 2, 0.008);
  rightLip.renderOrder = 9;
  group.add(rightLip);

  // Wide solid matte-black backing behind the stem so neon green never leaks through the slot
  const cavityGeo = new THREE.PlaneGeometry(0.16, sy1 - sy0 + 0.14);
  geometries.push(cavityGeo);
  const cavityMesh = new THREE.Mesh(cavityGeo, flatBlackMat);
  cavityMesh.position.set(-0.175, (sy0 + sy1) / 2, -0.045);
  cavityMesh.renderOrder = 1;
  group.add(cavityMesh);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
