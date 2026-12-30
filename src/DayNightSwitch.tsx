import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { renderPixelCanvas } from './pixelArt';

interface DayNightSwitchProps {
  isDay: boolean;
  onChange: (nextIsDay: boolean) => void;
  stageRef: RefObject<HTMLElement | null>;
}

type RGB = readonly [number, number, number];

const SPRING_STIFFNESS = 215;
const SPRING_DAMPING = 21.5;
const DRAG_THRESHOLD_PX = 5;
const FLICK_VELOCITY = 1.1;

// 3-stop luminous neon palette: Electric Blue (Night) -> Periwinkle-Pearl (Mid) -> Molten Amber (Day)
const NEON_CORE_NIGHT: RGB = [248, 251, 255];
const NEON_CORE_MID: RGB = [255, 247, 252];
const NEON_CORE_DAY: RGB = [255, 251, 214];

const NEON_MID_NIGHT: RGB = [134, 164, 255];
const NEON_MID_MID: RGB = [204, 158, 255];
const NEON_MID_DAY: RGB = [255, 206, 72];

const NEON_GLOW_NIGHT: RGB = [82, 118, 255];
const NEON_GLOW_MID: RGB = [206, 138, 255];
const NEON_GLOW_DAY: RGB = [248, 178, 46];

const WASH_NIGHT: RGB = [142, 170, 255];
const WASH_MID: RGB = [198, 156, 255];
const WASH_DAY: RGB = [255, 192, 68];

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb3(a: RGB, b: RGB, c: RGB, t: number): RGB {
  if (t <= 0.48) {
    const k = t / 0.48;
    return [
      Math.round(lerp(a[0], b[0], k)),
      Math.round(lerp(a[1], b[1], k)),
      Math.round(lerp(a[2], b[2], k)),
    ];
  }
  const k = (t - 0.48) / 0.52;
  return [
    Math.round(lerp(b[0], c[0], k)),
    Math.round(lerp(b[1], c[1], k)),
    Math.round(lerp(b[2], c[2], k)),
  ];
}

function rgbCss(rgb: RGB): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}

function rgbTriplet(rgb: RGB): string {
  return `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
}

export function DayNightSwitch({ isDay, onChange, stageRef }: DayNightSwitchProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const knobRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onChangeRef = useRef(onChange);
  const isDayRef = useRef(isDay);
  const suppressClickRef = useRef(false);

  onChangeRef.current = onChange;
  isDayRef.current = isDay;

  const physicsRef = useRef({
    x: isDay ? 1 : 0,
    v: 0,
    target: isDay ? 1 : 0,
    isDragging: false,
    pointerId: -1,
    dragStartX: 0,
    dragStartVal: 0,
    hasDragged: false,
    lastMoveX: 0,
    lastMoveTime: 0,
    dragVelocity: 0,
    isPressed: false,
    burstKick: 0,
    switchW: 304,
    switchH: 156.5,
    pad: 9,
    travelPx: 145,
    knobSize: 136,
    dpr: 1,
    reducedMotion: false,
    rafId: 0,
    lastFrameTime: 0,
    lastTwinkleTime: 0,
    elapsed: 0,
  });

  const applyVisuals = useCallback(() => {
    const p = physicsRef.current;
    const stage = stageRef.current;
    const btn = buttonRef.current;
    const t = clamp(p.x, 0, 1);

    // Squash & stretch driven by live horizontal spring/drag velocity
    const speed = Math.abs(p.v);
    const stretch = p.reducedMotion ? 0 : Math.min(speed * 0.046, 0.19);
    const pressScale = p.isPressed && !p.isDragging ? 0.972 : 1;
    const scaleX = (1 + stretch) * pressScale;
    const scaleY = (1 - stretch * 0.36) * pressScale;

    // Swinging neon edge light sweeps clockwise over the top:
    // 216deg (bottom-left L-edge in Night, untouched) -> 360deg (top) -> 446deg / 86deg (right edge in Day)
    const angleDeg = 216 + t * 230;
    const beamAngleDeg = 216 + t * 214;
    const angleRad = (angleDeg * Math.PI) / 180;
    const lightX = 50 + 50 * Math.sin(angleRad);
    const lightY = 50 - 50 * Math.cos(angleRad);

    // Orbiting light coordinate in outer track space for coupled double-rim lighting
    const clampedX = clamp(p.x, -0.04, 1.04);
    const knobCx = p.pad + p.knobSize * 0.5 + clampedX * p.travelPx;
    const knobCy = p.switchH * 0.5;
    const orbitR = p.switchH * 0.5;
    const trackLx = clamp(knobCx + orbitR * Math.sin(angleRad), 0, p.switchW);
    const trackLy = clamp(knobCy - orbitR * Math.cos(angleRad), 0, p.switchH);

    const core = mixRgb3(NEON_CORE_NIGHT, NEON_CORE_MID, NEON_CORE_DAY, t);
    const mid = mixRgb3(NEON_MID_NIGHT, NEON_MID_MID, NEON_MID_DAY, t);
    const glow = mixRgb3(NEON_GLOW_NIGHT, NEON_GLOW_MID, NEON_GLOW_DAY, t);
    const wash = mixRgb3(WASH_NIGHT, WASH_MID, WASH_DAY, t);
    const beamPeak = lerp(0.42, 0.78, t);
    const beamMid = lerp(0.2, 0.54, t);
    const beamSoft = lerp(0.05, 0.16, t);
    const cornerHot = lerp(0.18, 0.12, t);
    const cornerMid = lerp(0.26, 0.34, t);

    const rimR = p.knobSize * lerp(0.84, 0.67, t);
    const haloR = p.knobSize * lerp(0.86, 0.69, t);
    const contourR = p.knobSize * lerp(0.92, 0.72, t);
    const channelR = p.knobSize * lerp(0.78, 0.66, t);

    if (stage) {
      stage.style.setProperty('--t', t.toFixed(4));
    }

    if (btn) {
      const style = btn.style;
      style.setProperty('--t', t.toFixed(4));
      style.setProperty('--knob-x', p.x.toFixed(4));
      style.setProperty('--scale-x', scaleX.toFixed(4));
      style.setProperty('--scale-y', scaleY.toFixed(4));
      style.setProperty('--light-angle', `${angleDeg.toFixed(2)}deg`);
      style.setProperty('--beam-angle', `${beamAngleDeg.toFixed(2)}deg`);
      style.setProperty('--light-x', `${lightX.toFixed(2)}%`);
      style.setProperty('--light-y', `${lightY.toFixed(2)}%`);
      style.setProperty('--track-lx', `${trackLx.toFixed(2)}px`);
      style.setProperty('--track-ly', `${trackLy.toFixed(2)}px`);
      style.setProperty('--rim-r', `${rimR.toFixed(2)}px`);
      style.setProperty('--halo-r', `${haloR.toFixed(2)}px`);
      style.setProperty('--contour-r', `${contourR.toFixed(2)}px`);
      style.setProperty('--channel-r', `${channelR.toFixed(2)}px`);
      style.setProperty('--neon-core', rgbCss(core));
      style.setProperty('--neon-core-rgb', rgbTriplet(core));
      style.setProperty('--neon-mid', rgbCss(mid));
      style.setProperty('--neon-glow', rgbCss(glow));
      style.setProperty('--neon-wash-rgb', rgbTriplet(wash));
      style.setProperty('--beam-peak', beamPeak.toFixed(3));
      style.setProperty('--beam-mid', beamMid.toFixed(3));
      style.setProperty('--beam-soft', beamSoft.toFixed(3));
      style.setProperty('--corner-hot', cornerHot.toFixed(3));
      style.setProperty('--corner-mid', cornerMid.toFixed(3));
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
        renderPixelCanvas({
          ctx,
          size: p.knobSize,
          progress: p.x,
          velocity: p.v,
          burstKick: p.burstKick,
          time: p.elapsed,
          reducedMotion: p.reducedMotion,
        });
      }
    }
  }, [stageRef]);

  const startLoopRef = useRef<() => void>(() => {});

  const measureGeometry = useCallback(() => {
    const p = physicsRef.current;
    const btn = buttonRef.current;
    const knob = knobRef.current;
    const canvas = canvasRef.current;
    if (!btn || !knob || !canvas) return;

    const btnRect = btn.getBoundingClientRect();
    const knobRect = knob.getBoundingClientRect();
    const styles = getComputedStyle(btn);
    const pad = parseFloat(styles.getPropertyValue('--pad')) || 9;

    const knobSize = Math.max(64, parseFloat(styles.getPropertyValue('--knob-size')) || knobRect.width);
    const travelPx = Math.max(1, btnRect.width - knobSize - pad * 2);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    p.switchW = btnRect.width;
    p.switchH = btnRect.height;
    p.pad = pad;
    p.knobSize = knobSize;
    p.travelPx = travelPx;
    p.dpr = dpr;

    const targetW = Math.round(knobSize * dpr);
    const targetH = Math.round(knobSize * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    applyVisuals();
  }, [applyVisuals]);

  useEffect(() => {
    const p = physicsRef.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    p.reducedMotion = media.matches;

    const handleMediaChange = (event: MediaQueryListEvent) => {
      p.reducedMotion = event.matches;
      applyVisuals();
      startLoopRef.current();
    };
    media.addEventListener('change', handleMediaChange);

    const step = (now: number) => {
      p.rafId = 0;
      const dt = p.lastFrameTime ? Math.min((now - p.lastFrameTime) / 1000, 0.032) : 1 / 60;
      p.lastFrameTime = now;
      p.elapsed += dt;

      if (!p.isDragging) {
        if (p.reducedMotion) {
          p.x = p.target;
          p.v = 0;
          p.burstKick = 0;
        } else {
          const displacement = p.x - p.target;
          const force = -SPRING_STIFFNESS * displacement - SPRING_DAMPING * p.v;
          p.v += force * dt;
          p.x += p.v * dt;
          p.burstKick = Math.max(0, p.burstKick - dt * 2.8);
        }
      } else {
        // Gentle velocity smoothing toward 0 when user pauses pointer mid-drag
        p.dragVelocity *= Math.pow(0.05, dt);
        p.v = p.dragVelocity;
        p.burstKick = Math.max(0, p.burstKick - dt * 3.2);
      }

      const settled =
        !p.isDragging &&
        !p.isPressed &&
        Math.abs(p.x - p.target) < 0.0005 &&
        Math.abs(p.v) < 0.0005 &&
        p.burstKick < 0.001;

      if (settled) {
        p.x = p.target;
        p.v = 0;
        p.burstKick = 0;

        // Only twinkle stars in Night mode with motion allowed; throttle redraws to ~24fps
        const shouldTwinkle = p.target === 0 && !p.reducedMotion;
        if (!shouldTwinkle) {
          applyVisuals();
          return;
        }
        if (now - p.lastTwinkleTime >= 42) {
          p.lastTwinkleTime = now;
          applyVisuals();
        }
        p.rafId = requestAnimationFrame(step);
        return;
      }

      applyVisuals();
      p.rafId = requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (p.rafId === 0) {
        p.lastFrameTime = 0;
        p.rafId = requestAnimationFrame(step);
      }
    };
    startLoopRef.current = startLoop;

    measureGeometry();
    startLoop();

    const resizeObserver = new ResizeObserver(() => {
      measureGeometry();
    });
    if (buttonRef.current) {
      resizeObserver.observe(buttonRef.current);
    }

    return () => {
      if (p.rafId !== 0) {
        cancelAnimationFrame(p.rafId);
        p.rafId = 0;
      }
      media.removeEventListener('change', handleMediaChange);
      resizeObserver.disconnect();
    };
  }, [applyVisuals, measureGeometry]);

  // Sync external state changes (e.g., storage event, keyboard, click) into spring target
  useEffect(() => {
    const p = physicsRef.current;
    const nextTarget = isDay ? 1 : 0;
    if (p.target !== nextTarget) {
      p.target = nextTarget;
      if (!p.reducedMotion && !p.isDragging) {
        p.burstKick = Math.max(p.burstKick, 0.82);
      }
      startLoopRef.current();
    }
  }, [isDay]);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const p = physicsRef.current;
    p.pointerId = event.pointerId;
    p.dragStartX = event.clientX;
    p.dragStartVal = clamp(p.x, 0, 1);
    p.lastMoveX = event.clientX;
    p.lastMoveTime = performance.now();
    p.dragVelocity = 0;
    p.hasDragged = false;
    p.isPressed = true;
    p.isDragging = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    startLoopRef.current();
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    if (p.pointerId !== event.pointerId) return;

    const dx = event.clientX - p.dragStartX;
    if (!p.hasDragged && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      p.hasDragged = true;
      p.isDragging = true;
    }
    if (!p.hasDragged) return;

    const now = performance.now();
    const dt = Math.max(0.008, (now - p.lastMoveTime) / 1000);
    const instantVel = (event.clientX - p.lastMoveX) / p.travelPx / dt;
    p.dragVelocity = lerp(p.dragVelocity, clamp(instantVel, -8, 8), 0.42);
    p.lastMoveX = event.clientX;
    p.lastMoveTime = now;

    const raw = p.dragStartVal + dx / p.travelPx;
    if (raw < 0) {
      p.x = raw * 0.22;
    } else if (raw > 1) {
      p.x = 1 + (raw - 1) * 0.22;
    } else {
      p.x = raw;
    }
    p.v = p.dragVelocity;

    applyVisuals();
    startLoopRef.current();
  };

  const finishPointer = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const p = physicsRef.current;
    if (p.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const wasDragged = p.hasDragged;
    const flickV = p.dragVelocity;

    p.pointerId = -1;
    p.isPressed = false;
    p.isDragging = false;
    p.hasDragged = false;

    if (cancelled) {
      p.target = isDayRef.current ? 1 : 0;
      startLoopRef.current();
      return;
    }

    if (wasDragged) {
      suppressClickRef.current = true;
      let nextIsDay = p.x >= 0.5;
      if (flickV > FLICK_VELOCITY) {
        nextIsDay = true;
      } else if (flickV < -FLICK_VELOCITY) {
        nextIsDay = false;
      }

      p.target = nextIsDay ? 1 : 0;
      p.v = clamp(flickV, -7, 7);

      if (nextIsDay !== isDayRef.current) {
        if (!p.reducedMotion) {
          p.burstKick = 0.55;
        }
        onChangeRef.current(nextIsDay);
      }
      startLoopRef.current();
    } else {
      // Tap/click release — let spring launch crisply with a subtle burst kick
      suppressClickRef.current = true;
      const nextIsDay = !isDayRef.current;
      p.target = nextIsDay ? 1 : 0;
      if (!p.reducedMotion) {
        p.burstKick = 1.0;
      }
      onChangeRef.current(nextIsDay);
      startLoopRef.current();
    }
  };

  const handleClick = () => {
    // Guard against duplicate synthetic click after pointer drag/tap
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const p = physicsRef.current;
    const nextIsDay = !isDayRef.current;
    p.target = nextIsDay ? 1 : 0;
    if (!p.reducedMotion) {
      p.burstKick = 1.0;
    }
    onChangeRef.current(nextIsDay);
    startLoopRef.current();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'End') {
      event.preventDefault();
      if (!isDayRef.current) {
        if (!physicsRef.current.reducedMotion) physicsRef.current.burstKick = 1.0;
        onChangeRef.current(true);
      }
    } else if (event.key === 'ArrowLeft' || event.key === 'Home') {
      event.preventDefault();
      if (isDayRef.current) {
        if (!physicsRef.current.reducedMotion) physicsRef.current.burstKick = 1.0;
        onChangeRef.current(false);
      }
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={isDay}
      aria-label="Day mode"
      className="day-night-switch"
      data-mode={isDay ? 'day' : 'night'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <span className="track-outer-bloom" aria-hidden="true" />
      <span className="track track--night" aria-hidden="true" />
      <span className="track track--day" aria-hidden="true" />
      <span className="track-channel-glow" aria-hidden="true" />
      <span className="track-contour-bloom-blur" aria-hidden="true">
        <span className="track-contour-bloom" />
      </span>
      <span className="track-rim-halo-blur" aria-hidden="true">
        <span className="track-rim-halo" />
      </span>
      <span className="track-rim-core" aria-hidden="true" />

      <span ref={knobRef} className="knob" aria-hidden="true">
        <span className="knob-rim-halo-blur">
          <span className="knob-rim-halo">
            <span className="conic-rotor conic-rotor--halo" />
          </span>
        </span>

        <span className="knob-rim-core">
          <span className="conic-rotor conic-rotor--core" />
        </span>

        <span className="knob-shadow knob-shadow--night" />
        <span className="knob-shadow knob-shadow--day" />

        <span className="knob-glass">
          <span className="knob-face knob-face--night" />
          <span className="knob-face knob-face--day" />
          <span className="knob-edge-bleed-blur">
            <span className="knob-edge-bleed">
              <span className="conic-rotor conic-rotor--bleed" />
            </span>
          </span>
          <span className="knob-refraction-beam" />
          <span className="knob-inner-wash" />
          <span className="knob-sheen" />
          <canvas ref={canvasRef} className="knob-canvas" />
        </span>
      </span>
    </button>
  );
}
