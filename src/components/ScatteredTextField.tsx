import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildParticlesFromColumns,
  CharParticle,
  displacementToColor,
  generateScatteredColumns,
  Shockwave,
  stepFieldParticles,
} from '../lib/textField';

interface ScatteredTextFieldProps {
  sourceText: string;
  seed: number;
  testId?: string;
}

export function ScatteredTextField({
  sourceText,
  seed,
  testId,
}: ScatteredTextFieldProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [useCanvas, setUseCanvas] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMode = () => {
      const finePointer = window.matchMedia('(pointer: fine)').matches;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setUseCanvas(finePointer && !reduced);
      setIsMobile(window.innerWidth < 760);
    };
    checkMode();
    window.addEventListener('resize', checkMode);
    return () => window.removeEventListener('resize', checkMode);
  }, []);

  const staticColumns = useMemo(() => {
    if (useCanvas) return [];
    return generateScatteredColumns(sourceText, seed, isMobile ? 2 : 4, isMobile ? 24 : 34, 48);
  }, [sourceText, seed, useCanvas, isMobile]);

  useEffect(() => {
    if (!useCanvas) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let particles: CharParticle[] = [];
    const shockwaves: Shockwave[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    let rafId = 0;
    let isRunning = false;
    let isVisible = true;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let fontSizePx = 13.26; // 0.78rem at 17px root

    const rebuild = () => {
      const rect = container.getBoundingClientRect();
      const style = window.getComputedStyle(container);
      const padL = parseFloat(style.paddingLeft) || 0;
      const padR = parseFloat(style.paddingRight) || 0;
      width = Math.max(100, rect.width - padL - padR);
      height = Math.max(300, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
      fontSizePx = rootFont * 0.78;
      const lineHeightPx = fontSizePx * 1.75;
      const colGap = rootFont * 2; // 2rem gap
      const colCount = window.innerWidth < 760 ? 2 : 4;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `400 ${fontSizePx}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;
      const charWidth = Math.max(6.5, ctx.measureText('M').width);
      const colWidth = (width - colGap * (colCount - 1)) / colCount;
      const charsPerCol = Math.max(16, Math.floor(colWidth / charWidth));
      const topPadding = rootFont * 4.2;
      const rowsPerCol = Math.max(12, Math.ceil((height - topPadding) / lineHeightPx));

      const cols = generateScatteredColumns(
        sourceText,
        seed,
        colCount,
        charsPerCol,
        rowsPerCol
      );
      particles = buildParticlesFromColumns(
        cols,
        width,
        topPadding,
        colGap,
        charWidth,
        lineHeightPx
      );

      drawFrame();
    };

    const drawFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.font = `400 ${fontSizePx}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;
      ctx.textBaseline = 'top';

      let lastColor = '';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - p.homeX;
        const dy = p.y - p.homeY;
        const dist = Math.hypot(dx, dy);
        const col = displacementToColor(dist);
        if (col !== lastColor) {
          ctx.fillStyle = col;
          lastColor = col;
        }
        ctx.fillText(p.char, p.x, p.y);
      }
    };

    const tick = () => {
      rafId = 0;
      if (!isVisible) {
        isRunning = false;
        return;
      }
      const awake = stepFieldParticles(particles, pointer, shockwaves);
      drawFrame();
      if (awake) {
        rafId = requestAnimationFrame(tick);
      } else {
        isRunning = false;
      }
    };

    const wake = () => {
      if (!isVisible || isRunning) return;
      isRunning = true;
      rafId = requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isVisible) return;
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx >= -160 && lx <= rect.width + 160 && ly >= -160 && ly <= rect.height + 160) {
        pointer.x = lx;
        pointer.y = ly;
        pointer.active = true;
        wake();
      } else if (pointer.active) {
        pointer.active = false;
        wake();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!isVisible) return;
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx >= -240 && lx <= rect.width + 240 && ly >= -240 && ly <= rect.height + 240) {
        shockwaves.push({ x: lx, y: ly, strength: 1 });
        wake();
      }
    };

    const onPointerLeave = () => {
      if (pointer.active) {
        pointer.active = false;
        wake();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) {
          drawFrame();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          isRunning = false;
        }
      },
      { rootMargin: '120px' }
    );
    io.observe(container);

    const ro = new ResizeObserver(() => rebuild());
    ro.observe(container);

    // Rebuild once fonts load so monospace character width matches IBM Plex Mono exactly
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) rebuild();
    });

    rebuild();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [sourceText, seed, useCanvas]);

  return (
    <div
      ref={containerRef}
      className="text-field-layer"
      aria-hidden="true"
      data-testid={testId}
    >
      {useCanvas ? (
        <canvas ref={canvasRef} className="text-field-canvas" />
      ) : (
        <div className="text-field-static">
          {staticColumns.map((col, idx) => (
            <div key={idx}>{col.lines.join('\n')}</div>
          ))}
        </div>
      )}
    </div>
  );
}
