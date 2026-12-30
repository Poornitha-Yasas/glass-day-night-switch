export type MoonRole = 'crescent' | 'dither' | 'star' | 'none';
export type SunRole = 'core' | 'ray' | 'none';

interface GridPixel {
  gx: number;
  gy: number;
  role: MoonRole | SunRole;
  alpha: number;
  angle: number;
  radius: number;
}

export interface MorphParticle {
  mx: number;
  my: number;
  mAlpha: number;
  mRole: MoonRole;
  sx: number;
  sy: number;
  sAlpha: number;
  sRole: SunRole;
  /** Outward radial + tangential burst vector (in logical pixel units) */
  bx: number;
  by: number;
  /** Per-particle stagger shift for organic peel-off and reassembly */
  stagger: number;
  /** Velocity drag multiplier so loose pixels trail spring momentum */
  lag: number;
  /** Zero-gravity hover frequency and phase when paused mid-drag */
  hoverFreq: number;
  hoverPhase: number;
  /** Subtle mid-flight rotation/scale personality */
  sizeBias: number;
  sparklePhase: number;
  /** Warm vs cool peak spark tint mix (0..1) */
  sparkTint: number;
}

export interface RenderPixelParams {
  ctx: CanvasRenderingContext2D;
  size: number;
  /** Continuous progress 0 (night/moon) -> 1 (day/sun), clamped safely internally */
  progress: number;
  /** Knob horizontal spring velocity for subtle inertial pixel lag */
  velocity: number;
  /** Decaying extra scatter impulse triggered by click/keyboard toggle (0..1) */
  burstKick: number;
  /** Elapsed time in seconds for star twinkle and mid-drag hover shimmer */
  time: number;
  /** Respect prefers-reduced-motion: no scatter explosion, crisp crossfade */
  reducedMotion: boolean;
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic Mulberry32 PRNG — keeps particle behavior consistent with zero flicker */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMoonPixels(): GridPixel[] {
  const pixels: GridPixel[] = [];
  const cx = -1.0;
  const cy = 1.0;
  const outerR = 5.25;
  const cutCx = 1.45;
  const cutCy = -1.45;
  const cutR = 4.3;

  for (let y = -8; y <= 8; y++) {
    for (let x = -8; x <= 8; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const distOuter = Math.hypot(dx, dy);
      if (distOuter <= outerR) {
        const distCut = Math.hypot(x - cutCx, y - cutCy);
        if (distCut > cutR) {
          pixels.push({
            gx: x,
            gy: y,
            role: 'crescent',
            alpha: 0.96,
            angle: Math.atan2(y, x),
            radius: Math.hypot(x, y),
          });
        } else if ((Math.abs(x) + Math.abs(y)) % 2 === 0) {
          pixels.push({
            gx: x,
            gy: y,
            role: 'dither',
            alpha: 0.44,
            angle: Math.atan2(y, x),
            radius: Math.hypot(x, y),
          });
        }
      }
    }
  }

  // Upper-right 5-pixel plus sparkle + 2 single-pixel companion stars
  const stars: Array<[number, number, number]> = [
    [5, -4, 0.88],
    [4, -4, 0.72],
    [6, -4, 0.72],
    [5, -5, 0.72],
    [5, -3, 0.72],
    [2, -6, 0.78],
    [6, -1, 0.78],
  ];

  for (const [x, y, alpha] of stars) {
    pixels.push({
      gx: x,
      gy: y,
      role: 'star',
      alpha,
      angle: Math.atan2(y, x),
      radius: Math.hypot(x, y),
    });
  }

  return pixels;
}

function buildSunPixels(): GridPixel[] {
  const pixels: GridPixel[] = [];

  // Rounded 7x7 core disc (45 pixels)
  for (let y = -3; y <= 3; y++) {
    for (let x = -3; x <= 3; x++) {
      if (Math.abs(x) === 3 && Math.abs(y) === 3) continue;
      pixels.push({
        gx: x,
        gy: y,
        role: 'core',
        alpha: 0.95,
        angle: Math.atan2(y, x),
        radius: Math.hypot(x, y),
      });
    }
  }

  // 4 cardinal rays (1-cell gap, 3 pixels each)
  for (let i = 5; i <= 7; i++) {
    const cardinals: Array<[number, number]> = [
      [0, -i],
      [0, i],
      [-i, 0],
      [i, 0],
    ];
    for (const [x, y] of cardinals) {
      pixels.push({
        gx: x,
        gy: y,
        role: 'ray',
        alpha: 0.9,
        angle: Math.atan2(y, x),
        radius: Math.hypot(x, y),
      });
    }
  }

  // 4 diagonal rays (1-cell gap, 2 pixels each)
  for (let i = 4; i <= 5; i++) {
    const diags: Array<[number, number]> = [
      [-i, -i],
      [i, -i],
      [-i, i],
      [i, i],
    ];
    for (const [x, y] of diags) {
      pixels.push({
        gx: x,
        gy: y,
        role: 'ray',
        alpha: 0.88,
        angle: Math.atan2(y, x),
        radius: Math.hypot(x, y),
      });
    }
  }

  return pixels;
}

function compareByAngleRadius(a: GridPixel, b: GridPixel): number {
  const angleDiff = a.angle - b.angle;
  if (Math.abs(angleDiff) > 0.001) return angleDiff;
  return a.radius - b.radius;
}

function createMorphParticles(): MorphParticle[] {
  const moon = buildMoonPixels().sort(compareByAngleRadius);
  const sun = buildSunPixels().sort(compareByAngleRadius);
  const count = Math.max(moon.length, sun.length);
  const rand = createSeededRandom(0x2a7f9c13);

  const particles: MorphParticle[] = [];

  for (let i = 0; i < count; i++) {
    const m = i < moon.length ? moon[i] : null;
    const s = i < sun.length ? sun[i] : null;

    // Pair surplus pixels to nearest-angle counterpart so they dissolve/materialize gracefully
    const mFallback = moon[Math.floor((i / count) * moon.length) % moon.length];
    const sFallback = sun[Math.floor((i / count) * sun.length) % sun.length];

    const mx = m ? m.gx : mFallback.gx;
    const my = m ? m.gy : mFallback.gy;
    const mAlpha = m ? m.alpha : 0;
    const mRole = (m ? m.role : 'none') as MoonRole;

    const sx = s ? s.gx : sFallback.gx;
    const sy = s ? s.gy : sFallback.gy;
    const sAlpha = s ? s.alpha : 0;
    const sRole = (s ? s.role : 'none') as SunRole;

    const midX = (mx + sx) * 0.5;
    const midY = (my + sy) * 0.5;
    const baseAngle = Math.atan2(midY + (rand() - 0.5) * 2.2, midX + (rand() - 0.5) * 2.2);
    const swirlOffset = (rand() - 0.5) * 0.9;
    const burstAngle = baseAngle + swirlOffset;
    const burstMag = 5.4 + rand() * 8.2;

    particles.push({
      mx,
      my,
      mAlpha,
      mRole,
      sx,
      sy,
      sAlpha,
      sRole,
      bx: Math.cos(burstAngle) * burstMag,
      by: Math.sin(burstAngle) * burstMag,
      stagger: (rand() - 0.5) * 0.17,
      lag: 0.45 + rand() * 0.95,
      hoverFreq: 1.8 + rand() * 2.6,
      hoverPhase: rand() * Math.PI * 2,
      sizeBias: 0.8 + rand() * 0.42,
      sparklePhase: rand() * Math.PI * 2,
      sparkTint: rand(),
    });
  }

  return particles;
}

const PARTICLES: readonly MorphParticle[] = createMorphParticles();

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderPixelCanvas({
  ctx,
  size,
  progress,
  velocity,
  burstKick,
  time,
  reducedMotion,
}: RenderPixelParams): void {
  const p = clamp01(progress);
  ctx.clearRect(0, 0, size, size);

  // 17x17 logical grid occupying ~61% of the glass knob face
  const cell = size * 0.0365;
  const pxBase = Math.max(2, Math.floor(cell * 0.78));
  const half = size * 0.5;

  const clampedVel = Math.max(-7, Math.min(7, velocity));
  const globalBurstEnv = reducedMotion
    ? 0
    : Math.min(1.25, Math.pow(Math.sin(Math.PI * p), 1.25) + burstKick * 0.28);

  const isSettledNight = p < 0.002 && globalBurstEnv < 0.002;
  const isSettledDay = p > 0.998 && globalBurstEnv < 0.002;

  for (let i = 0; i < PARTICLES.length; i++) {
    const pt = PARTICLES[i];

    // Fast path: razor-sharp snapped moon pixels in settled night
    if (isSettledNight) {
      if (pt.mAlpha <= 0.001) continue;
      const drawX = Math.round(half + pt.mx * cell - pxBase * 0.5);
      const drawY = Math.round(half + pt.my * cell - pxBase * 0.5);

      let alpha = pt.mAlpha;
      if (pt.mRole === 'star' && !reducedMotion) {
        const twinkle = 0.78 + 0.22 * Math.sin(time * 2.1 + pt.sparklePhase);
        alpha *= twinkle;
      }

      if (pt.mRole === 'dither') {
        ctx.fillStyle = `rgba(168, 178, 204, ${alpha.toFixed(3)})`;
      } else if (pt.mRole === 'star') {
        ctx.fillStyle = `rgba(226, 234, 255, ${alpha.toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      }
      ctx.fillRect(drawX, drawY, pxBase, pxBase);
      continue;
    }

    // Fast path: razor-sharp snapped sun pixels in settled day
    if (isSettledDay) {
      if (pt.sAlpha <= 0.001) continue;
      const drawX = Math.round(half + pt.sx * cell - pxBase * 0.5);
      const drawY = Math.round(half + pt.sy * cell - pxBase * 0.5);
      ctx.fillStyle = `rgba(76, 76, 78, ${pt.sAlpha.toFixed(3)})`;
      ctx.fillRect(drawX, drawY, pxBase, pxBase);
      continue;
    }

    // Morph / burst interpolation path
    const localP = reducedMotion ? p : clamp01((p + pt.stagger * Math.sin(Math.PI * p)) / 1);
    const travelT = smoothstep(0.08, 0.92, localP);
    const localBurst = reducedMotion
      ? 0
      : Math.min(1.25, Math.pow(Math.sin(Math.PI * localP), 1.32) + burstKick * 0.34);

    // Base grid interpolation
    let gx = lerp(pt.mx, pt.sx, travelT);
    let gy = lerp(pt.my, pt.sy, travelT);

    // Add loose pixel scatter + spring velocity trail + zero-g hover when held mid-drag
    if (localBurst > 0.001) {
      const hoverX = Math.sin(time * pt.hoverFreq + pt.hoverPhase) * 0.42;
      const hoverY = Math.cos(time * (pt.hoverFreq * 0.85) + pt.hoverPhase) * 0.42;
      const velLag = -clampedVel * pt.lag * 0.62;
      gx += (pt.bx + hoverX) * localBurst + velLag * Math.min(1, localBurst);
      gy += (pt.by + hoverY) * localBurst;
    }

    // Pixel size gently varies mid-flight for tactile sparkle energy
    const scale = 1 + localBurst * (pt.sizeBias - 0.92) * 0.55;
    const drawSize = Math.max(1.6, pxBase * scale);
    const x = half + gx * cell - drawSize * 0.5;
    const y = half + gy * cell - drawSize * 0.5;

    // Color blend: Night white/cool-dither -> Luminous pearlescent/amber burst sparks -> Day charcoal
    const mR = pt.mRole === 'dither' ? 168 : pt.mRole === 'star' ? 226 : 255;
    const mG = pt.mRole === 'dither' ? 178 : pt.mRole === 'star' ? 234 : 255;
    const mB = pt.mRole === 'dither' ? 204 : pt.mRole === 'star' ? 255 : 255;
    const sR = 72;
    const sG = 72;
    const sB = 74;

    let r = lerp(mR, sR, travelT);
    let g = lerp(mG, sG, travelT);
    let b = lerp(mB, sB, travelT);

    if (localBurst > 0.02) {
      // Mid-flight particles catch a crisp blue-to-amber neon tint against frosted glass
      const sparkR = lerp(120, 224, pt.sparkTint * 0.35 + travelT * 0.65);
      const sparkG = lerp(142, 136, pt.sparkTint * 0.35 + travelT * 0.65);
      const sparkB = lerp(255, 42, travelT);
      const glowMix = Math.min(0.62, localBurst * 0.58);
      r = lerp(r, sparkR, glowMix);
      g = lerp(g, sparkG, glowMix);
      b = lerp(b, sparkB, glowMix);
    }

    let alpha = lerp(pt.mAlpha, pt.sAlpha, travelT);
    // Keep surplus pixels visible briefly as glowing sparks before fading out
    if (localBurst > 0.01 && (pt.mAlpha === 0 || pt.sAlpha === 0)) {
      alpha = Math.max(alpha, localBurst * 0.8);
    } else if (localBurst > 0.01 && pt.mRole === 'dither') {
      alpha = Math.max(alpha, 0.44 + localBurst * 0.42);
    }

    if (alpha <= 0.01) continue;

    ctx.fillStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${clamp01(alpha).toFixed(3)})`;
    ctx.fillRect(x, y, drawSize, drawSize);
  }
}
