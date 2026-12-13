export interface CharParticle {
  char: string;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Shockwave {
  x: number;
  y: number;
  strength: number; // decays from 1 -> 0
}

export interface FieldLayoutColumn {
  lines: string[];
}

export const FIELD_CURSOR_RADIUS = 150;
export const FIELD_SPRING = 0.05;
export const FIELD_DAMPING = 0.84;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic ragged "damaged printout" columns from source text and seed.
 * - Ragged lines of 55-100% column width
 * - Random leading indents
 * - Occasional mid-line gaps of 6-18 spaces
 * - Dropped characters (~3.5%)
 * - Truncated lines and occasional blank lines
 */
export function generateScatteredColumns(
  sourceText: string,
  seed: number,
  columnCount: number,
  charsPerColumn: number,
  rowsPerColumn: number
): FieldLayoutColumn[] {
  const rand = mulberry32(seed);
  const clean = sourceText.replace(/\s+/g, ' ').trim();
  const baseText = clean.length > 0 ? clean : 'Fable opens five rooms.';
  const stream = `${baseText} `;
  let cursor = Math.floor(rand() * stream.length);

  const columns: FieldLayoutColumn[] = [];
  const safeCols = Math.max(1, columnCount);
  const safeWidth = Math.max(16, charsPerColumn);

  for (let col = 0; col < safeCols; col++) {
    const lines: string[] = [];
    for (let row = 0; row < rowsPerColumn; row++) {
      // Occasional blank line (~12%)
      if (rand() < 0.12) {
        lines.push('');
        continue;
      }

      // Random leading indent (0..22% of column)
      const indent = rand() < 0.45 ? Math.floor(rand() * Math.max(2, Math.floor(safeWidth * 0.22))) : 0;
      // Target ragged line length: 55-100% of column width
      const targetFrac = 0.55 + rand() * 0.45;
      let targetLen = Math.max(8, Math.floor(safeWidth * targetFrac));

      // Occasional truncated line (~11%)
      if (rand() < 0.11) {
        targetLen = Math.max(6, Math.floor(targetLen * (0.35 + rand() * 0.35)));
      }

      let line = ' '.repeat(indent);

      // Decide if we inject a mid-line gap of 6-18 spaces (~26%)
      const hasMidGap = rand() < 0.26 && targetLen - indent > 18;
      const gapAt = hasMidGap
        ? indent + 4 + Math.floor(rand() * Math.max(2, (targetLen - indent) * 0.45))
        : -1;
      const gapSize = hasMidGap ? 6 + Math.floor(rand() * 13) : 0;
      let gapInserted = false;

      while (line.length < targetLen) {
        if (hasMidGap && !gapInserted && line.length >= gapAt) {
          line += ' '.repeat(Math.min(gapSize, Math.max(0, targetLen - line.length)));
          gapInserted = true;
          continue;
        }
        const ch = stream[cursor % stream.length];
        cursor++;
        // 3.5% dropped character chance (replace with space)
        if (ch !== ' ' && rand() < 0.035) {
          line += ' ';
        } else {
          line += ch;
        }
      }

      lines.push(line.slice(0, safeWidth));
    }
    columns.push({ lines });
  }

  return columns;
}

/**
 * Returns RGBA colour string for a character based on its displacement from home.
 * - at rest: 17% chalk (#f1f1ee)
 * - slightly moved: 45% chalk
 * - further: 65% neon (#00ff1f)
 * - furthest: solid neon (#00ff1f)
 */
export function displacementToColor(dist: number): string {
  if (dist < 1.5) return 'rgba(241, 241, 238, 0.17)';
  if (dist < 7) return 'rgba(241, 241, 238, 0.45)';
  if (dist < 18) return 'rgba(0, 255, 31, 0.65)';
  return 'rgba(0, 255, 31, 1)';
}

/**
 * Builds particle array from deterministic columns measured in CSS pixels.
 */
export function buildParticlesFromColumns(
  columns: FieldLayoutColumn[],
  width: number,
  topPadding: number,
  colGap: number,
  charWidth: number,
  lineHeightPx: number
): CharParticle[] {
  const colCount = Math.max(1, columns.length);
  const colWidth = (width - colGap * (colCount - 1)) / colCount;
  const particles: CharParticle[] = [];

  for (let c = 0; c < colCount; c++) {
    const x0 = c * (colWidth + colGap);
    const lines = columns[c].lines;
    for (let r = 0; r < lines.length; r++) {
      const line = lines[r];
      const y = topPadding + r * lineHeightPx;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === ' ') continue;
        const x = x0 + i * charWidth;
        if (x > x0 + colWidth) break;
        particles.push({
          char: ch,
          homeX: x,
          homeY: y,
          x,
          y,
          vx: 0,
          vy: 0,
        });
      }
    }
  }

  return particles;
}

/**
 * Advances character particle simulation by one tick.
 * Returns true if any particle is still moving or displaced (false => simulation can sleep).
 */
export function stepFieldParticles(
  particles: CharParticle[],
  pointer: { x: number; y: number; active: boolean },
  shockwaves: Shockwave[]
): boolean {
  const r2 = FIELD_CURSOR_RADIUS * FIELD_CURSOR_RADIUS;
  let awake = false;

  // Decay shockwaves
  for (let s = shockwaves.length - 1; s >= 0; s--) {
    shockwaves[s].strength *= 0.86;
    if (shockwaves[s].strength < 0.02) {
      shockwaves.splice(s, 1);
    } else {
      awake = true;
    }
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // Pointer radial push with quadratic proximity falloff
    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 0.001) {
        const dist = Math.sqrt(d2);
        const prox = 1 - dist / FIELD_CURSOR_RADIUS;
        const force = prox * prox * 12.5;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    // Click shockwaves: 5x force, larger radius (260px), decaying
    for (let s = 0; s < shockwaves.length; s++) {
      const sw = shockwaves[s];
      const swRadius = FIELD_CURSOR_RADIUS * 1.75;
      const dx = p.x - sw.x;
      const dy = p.y - sw.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < swRadius * swRadius && d2 > 0.001) {
        const dist = Math.sqrt(d2);
        const prox = 1 - dist / swRadius;
        const force = prox * prox * 12.5 * 5 * sw.strength;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    // Spring back toward home position
    p.vx += (p.homeX - p.x) * FIELD_SPRING;
    p.vy += (p.homeY - p.y) * FIELD_SPRING;

    // Damping
    p.vx *= FIELD_DAMPING;
    p.vy *= FIELD_DAMPING;

    p.x += p.vx;
    p.y += p.vy;

    const dispX = p.x - p.homeX;
    const dispY = p.y - p.homeY;
    if (
      Math.abs(dispX) > 0.06 ||
      Math.abs(dispY) > 0.06 ||
      Math.abs(p.vx) > 0.04 ||
      Math.abs(p.vy) > 0.04
    ) {
      awake = true;
    } else {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
    }
  }

  return awake;
}
