import * as THREE from 'three';
import {
  cameraZForPixelScale,
  DISC_STACK_STEP,
  evaluateChoreography,
  MeasuredLayout,
  SceneChoreographyOutput,
  TransformState,
} from './choreography';
import { DISC_ARTWORK_ORDER } from './content';
import {
  buildStudioEnvironment,
  createDiscModel,
  createJewelCaseModel,
  createLetterFModel,
  DiscMeshParts,
  JewelCaseParts,
  LetterFParts,
} from './models';
import {
  ArtworkTextureBank,
  disposeArtworkTextures,
  loadArtworkTextures,
} from './textures';

export interface SceneController {
  setLayout: (layout: MeasuredLayout, staticFallback: boolean) => void;
  setScroll: (scrollY: number) => SceneChoreographyOutput | null;
  requestRender: () => void;
  dispose: () => void;
  isWebGLAvailable: boolean;
  isSoftwareGl: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function applyTransform(obj: THREE.Object3D, state: TransformState): void {
  obj.visible = state.visible;
  if (!state.visible) return;
  obj.position.set(state.pos.x, state.pos.y, state.pos.z);
  obj.rotation.set(state.rot.x, state.rot.y, state.rot.z);
  obj.scale.setScalar(state.scale);
}

export function createSceneController(
  container: HTMLElement,
  onFallbackChange?: (webglActive: boolean) => void
): SceneController {
  const isSoftwareGl = detectSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;

  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    onFallbackChange?.(false);
    return {
      setLayout: () => {},
      setScroll: () => null,
      requestRender: () => {},
      dispose: () => {},
      isWebGLAvailable: false,
      isSoftwareGl: true,
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
  );
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.testid = 'webgl-canvas';
  container.appendChild(canvas);

  const scene = new THREE.Scene();

  // Camera: perspective, 35 deg vertical FOV, placed so 1 world unit == 1 CSS pixel at depth 0
  const camera = new THREE.PerspectiveCamera(
    35,
    window.innerWidth / Math.max(1, window.innerHeight),
    20,
    7000
  );
  camera.position.set(0, 0, cameraZForPixelScale(window.innerHeight, 35));
  camera.lookAt(0, 0, 0);

  // Studio environment (4 bright panels in dark grey room)
  const envMap = buildStudioEnvironment(renderer);
  scene.environment = envMap;

  // Lighting: white directional light (intensity 1.5) from upper-left-front + soft hemisphere fill
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(-700, 820, 1100);
  scene.add(dirLight);

  const hemiLight = new THREE.HemisphereLight(0xf6f6f3, 0x26262a, 0.75);
  scene.add(hemiLight);

  // On-demand render scheduler with afterDraw pacing on software WebGL
  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let disposed = false;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 45);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 50);
    }
  };

  let currentLayout: MeasuredLayout | null = null;
  let currentStaticFallback = false;
  let currentScrollY = 0;
  let latestOutput: SceneChoreographyOutput | null = null;

  const requestRender = () => {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      syncSceneState();
      renderer.render(scene, camera);
      const done = () => {
        renderBusy = false;
        if (renderDirty && !disposed) requestRender();
      };
      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  };

  // Load 4 CloudFront artwork textures
  const textureBank: ArtworkTextureBank = loadArtworkTextures(renderer, () => {
    requestRender();
  });

  // Build Jewel Case (front cover = artwork 2, inside track-index = artwork 4)
  const jewelCase: JewelCaseParts = createJewelCaseModel(
    textureBank.artwork2,
    textureBank.artwork4,
    isSoftwareGl
  );
  scene.add(jewelCase.group);

  // Build 5 Hero / Booklet discs, 5 About mini discs, and 5 Spec discs
  const heroDiscs: DiscMeshParts[] = [];
  const miniDiscs: DiscMeshParts[] = [];
  const specDiscs: DiscMeshParts[] = [];

  for (let i = 0; i < 5; i++) {
    const artKey = DISC_ARTWORK_ORDER[i];
    const isFifth = i === 4;

    const hd = createDiscModel(textureBank[artKey], isFifth, isSoftwareGl);
    scene.add(hd.group);
    heroDiscs.push(hd);

    const md = createDiscModel(textureBank[artKey], isFifth, isSoftwareGl);
    scene.add(md.group);
    miniDiscs.push(md);

    const sd = createDiscModel(textureBank[artKey], isFifth, isSoftwareGl);
    scene.add(sd.group);
    specDiscs.push(sd);
  }

  // Build extruded flat black Letter "F" with vertical slot
  const letterF: LetterFParts = createLetterFModel();
  scene.add(letterF.group);

  // Pre-warm shaders on GPU (skip on software WebGL per threejs skill)
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  const syncSceneState = () => {
    if (!currentLayout) return;
    const out = evaluateChoreography(
      currentScrollY,
      currentLayout,
      currentStaticFallback
    );
    latestOutput = out;

    // Expose live phase on canvas for verifiable state checks
    canvas.dataset.phase = out.phase;

    // Jewel Case
    jewelCase.group.visible = out.jewelCase.visible;
    if (out.jewelCase.visible) {
      jewelCase.group.position.set(
        out.jewelCase.pos.x,
        out.jewelCase.pos.y,
        out.jewelCase.pos.z
      );
      jewelCase.group.rotation.set(
        out.jewelCase.rot.x,
        out.jewelCase.rot.y,
        out.jewelCase.rot.z
      );
      jewelCase.group.scale.setScalar(out.jewelCase.scale);
      // Negative Y rotation swings the left-hinged lid open toward -X / viewer
      jewelCase.lidPivot.rotation.y = -out.jewelCase.lidAngle;
    }

    // 5 Hero / Booklet discs — re-parent inside tray when seated on hub so they stay locked during 360 spin
    for (let i = 0; i < 5; i++) {
      const ds = out.heroDiscs[i];
      const discObj = heroDiscs[i].group;
      if (ds.inCase && out.jewelCase.visible) {
        if (discObj.parent !== jewelCase.trayDiscAnchor) {
          jewelCase.trayDiscAnchor.add(discObj);
        }
        discObj.visible = ds.visible;
        const idx = ds.caseStackIndex ?? i;
        discObj.position.set(0.11, 0, -0.055 + idx * DISC_STACK_STEP);
        // Mirror side faces outward after 180 flip in Hero
        discObj.rotation.set(0, Math.PI, 0);
        discObj.scale.setScalar(0.96);
      } else {
        if (discObj.parent !== scene) {
          scene.add(discObj);
        }
        applyTransform(discObj, ds);
      }
    }

    // 5 About mini discs
    for (let i = 0; i < 5; i++) {
      applyTransform(miniDiscs[i].group, out.miniDiscs[i]);
    }

    // 5 Spec discs
    for (let i = 0; i < 5; i++) {
      applyTransform(specDiscs[i].group, out.specDiscs[i]);
    }

    // Extruded Letter F
    letterF.group.visible = out.letterF.visible;
    if (out.letterF.visible) {
      letterF.group.position.set(
        out.letterF.pos.x,
        out.letterF.pos.y,
        out.letterF.pos.z
      );
      letterF.group.scale.setScalar(out.letterF.scale);
    }
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    onFallbackChange?.(false);
  };
  const handleContextRestored = () => {
    onFallbackChange?.(true);
    requestRender();
  };

  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);

  onFallbackChange?.(true);

  return {
    isWebGLAvailable: true,
    isSoftwareGl,
    setLayout(layout: MeasuredLayout, staticFallback: boolean) {
      currentLayout = layout;
      currentStaticFallback = staticFallback;
      camera.aspect = layout.vw / Math.max(1, layout.vh);
      camera.position.z = cameraZForPixelScale(layout.vh, 35);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
      );
      renderer.setSize(layout.vw, layout.vh, false);
      requestRender();
    },
    setScroll(scrollY: number) {
      currentScrollY = scrollY;
      if (currentLayout) {
        latestOutput = evaluateChoreography(
          currentScrollY,
          currentLayout,
          currentStaticFallback
        );
      }
      requestRender();
      return latestOutput;
    },
    requestRender,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      heroDiscs.forEach((d) => d.dispose());
      miniDiscs.forEach((d) => d.dispose());
      specDiscs.forEach((d) => d.dispose());
      jewelCase.dispose();
      letterF.dispose();
      disposeArtworkTextures(textureBank);
      envMap.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    },
  };
}
