import * as THREE from 'three';
import { ArtworkKey, TEXTURE_URLS } from './content';

export interface ArtworkTexturePair {
  colorMap: THREE.Texture;
  metalnessMap: THREE.Texture;
  onSwap: (cb: (pair: { colorMap: THREE.Texture; metalnessMap: THREE.Texture }) => void) => void;
}

export type ArtworkTextureBank = Record<ArtworkKey, ArtworkTexturePair>;

/**
 * Generates high-contrast technical line-art fallback canvases matching each artwork's design
 * so the discs and booklet never render blank while the 1254x1254 PNGs load.
 */
function createProceduralFallbackCanvas(key: ArtworkKey): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#e5e5e2';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#0d0d0d';
  ctx.fillStyle = '#0d0d0d';

  if (key === 'artwork1') {
    ctx.lineWidth = 2;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r0 = i % 6 === 0 ? 215 : 228;
      const r1 = 242;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      const a0 = (i / 40) * Math.PI * 2;
      const a1 = a0 + 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * 115, cy + Math.sin(a0) * 115);
      ctx.lineTo(cx + Math.cos(a1) * 198, cy + Math.sin(a1) * 198);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 200, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'artwork2') {
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 212, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 196, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.quadraticCurveTo(90, -110, 48, -185);
      ctx.quadraticCurveTo(10, -120, -28, -50);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (key === 'artwork3') {
    ctx.fillRect(0, cy - 28, size, 56);
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 2.5;
    for (let k = -1; k <= 1; k++) {
      ctx.strokeRect(cx - 140 + k * 22, cy - 135 + k * 28, 280, 90);
    }
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const x = 60 + t * 392;
      const yOff = Math.sin(t * Math.PI * 3) * 110;
      ctx.beginPath();
      ctx.moveTo(x, cy - 140 + yOff * 0.4);
      ctx.lineTo(x + 16, cy + 140 - yOff * 0.4);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#eeeeea';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0d0d0d';
    ctx.font = '12px monospace';
    const rows = [
      'FABLE / FIVE ROOMS',
      '01  FOYER      HOME RECORDINGS',
      '02  CHAMBER    STUDIO PIECES',
      '03  HALL       CLUB SESSIONS',
      '04  CELLAR     UNRELEASED CLUB SET',
      '05  ATTIC      UNRELEASED HOME SET',
    ];
    rows.forEach((row, idx) => {
      ctx.fillText(row, 34, 48 + idx * 20);
    });
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(34, 56);
    ctx.lineTo(295, 56);
    ctx.stroke();
  }

  return canvas;
}

export function loadArtworkTextures(
  renderer: THREE.WebGLRenderer,
  onTextureUpdated: () => void
): ArtworkTextureBank {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const keys: ArtworkKey[] = ['artwork1', 'artwork2', 'artwork3', 'artwork4'];
  const bank = {} as ArtworkTextureBank;

  for (const key of keys) {
    const fallbackCanvas = createProceduralFallbackCanvas(key);

    const initialColor = new THREE.CanvasTexture(fallbackCanvas);
    initialColor.colorSpace = THREE.SRGBColorSpace;
    initialColor.anisotropy = maxAniso;

    const initialMetal = new THREE.CanvasTexture(fallbackCanvas);
    initialMetal.colorSpace = THREE.NoColorSpace;
    initialMetal.anisotropy = maxAniso;

    const listeners: Array<(pair: { colorMap: THREE.Texture; metalnessMap: THREE.Texture }) => void> = [];

    const pair: ArtworkTexturePair = {
      colorMap: initialColor,
      metalnessMap: initialMetal,
      onSwap(cb) {
        listeners.push(cb);
      },
    };
    bank[key] = pair;

    // Load the exact 1254x1254 PNG cross-origin into brand-new THREE.Texture objects
    // to avoid WebGL2 immutable texStorage2D dimension mismatch warnings.
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      const realColor = new THREE.Texture(img);
      realColor.colorSpace = THREE.SRGBColorSpace;
      realColor.anisotropy = maxAniso;
      realColor.needsUpdate = true;

      const realMetal = new THREE.Texture(img);
      realMetal.colorSpace = THREE.NoColorSpace;
      realMetal.anisotropy = maxAniso;
      realMetal.needsUpdate = true;

      const prevColor = pair.colorMap;
      const prevMetal = pair.metalnessMap;

      pair.colorMap = realColor;
      pair.metalnessMap = realMetal;

      listeners.forEach((cb) => cb({ colorMap: realColor, metalnessMap: realMetal }));

      prevColor.dispose();
      prevMetal.dispose();
      onTextureUpdated();
    };
    img.onerror = () => {
      onTextureUpdated();
    };
    img.src = TEXTURE_URLS[key];
  }

  return bank;
}

export function disposeArtworkTextures(bank: ArtworkTextureBank): void {
  (Object.keys(bank) as ArtworkKey[]).forEach((key) => {
    bank[key].colorMap.dispose();
    bank[key].metalnessMap.dispose();
  });
}
