import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { cx } from './cx';

export interface Pt { x: number; y: number }
export type Stroke = Pt[];

export interface HandwritingCanvasProps {
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
  /** Model character drawn faintly underneath (for comparing after an attempt). */
  ghost?: string | null;
  disabled?: boolean;
  label: string;
  className?: string;
  /** Reports the drawing surface size in CSS pixels (for stroke encoding). */
  onSize?: (size: { width: number; height: number }) => void;
}

const HAND_FONT = "'Klee One', 'YuKyokasho', 'Shippori Mincho B1', serif";

/**
 * Square writing pad. Pointer events cover mouse, touch and stylus; touch-action
 * is disabled on the pad so drawing doesn't scroll the page. Strokes are kept
 * in CSS pixels; the canvas is scaled for the device pixel ratio.
 */
export function HandwritingCanvas({ strokes, onChange, ghost, disabled, label, className, onSize }: HandwritingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef<Stroke | null>(null);
  const size = useRef({ width: 0, height: 0 });

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width, height } = size.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dpr = canvas.width / Math.max(1, width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ghost) {
      ctx.save();
      ctx.fillStyle = 'rgba(196, 179, 255, 0.22)';
      ctx.font = `600 ${Math.round(height * 0.78)}px ${HAND_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ghost, width / 2, height * 0.53);
      ctx.restore();
    }
    ctx.strokeStyle = '#f3f0fa';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, width * 0.028);
    const all = current.current ? [...strokes, current.current] : strokes;
    for (const s of all) {
      if (s.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(s[0]!.x, s[0]!.y);
      if (s.length === 1) ctx.lineTo(s[0]!.x + 0.1, s[0]!.y + 0.1);
      // Midpoint quadratic smoothing.
      for (let i = 1; i < s.length - 1; i++) {
        const mx = (s[i]!.x + s[i + 1]!.x) / 2;
        const my = (s[i]!.y + s[i + 1]!.y) / 2;
        ctx.quadraticCurveTo(s[i]!.x, s[i]!.y, mx, my);
      }
      if (s.length > 1) ctx.lineTo(s.at(-1)!.x, s.at(-1)!.y);
      ctx.stroke();
    }
  }, [strokes, ghost]);

  // Size the backing store to the element and the device pixel ratio.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      size.current = { width: rect.width, height: rect.height };
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      onSize?.(size.current);
      redraw();
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [redraw, onSize]);

  useEffect(() => {
    redraw();
    // Redraw once the handwriting font arrives so the model glyph isn't a fallback.
    if (ghost && typeof document !== 'undefined' && document.fonts?.load) {
      void document.fonts.load(`600 48px 'Klee One'`, ghost).then(redraw).catch(() => undefined);
    }
  }, [redraw, ghost]);

  const point = (e: ReactPointerEvent<HTMLCanvasElement> | PointerEvent): Pt => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    current.current = [point(e)];
    redraw();
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!current.current) return;
    const events = typeof e.nativeEvent.getCoalescedEvents === 'function' ? e.nativeEvent.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e.nativeEvent]) current.current.push(point(ev));
    redraw();
  };
  const finish = () => {
    const s = current.current;
    current.current = null;
    if (s && s.length > 0) onChange([...strokes, s]);
  };

  return (
    <div className={cx('relative aspect-square w-full max-w-80 select-none', className)}>
      {/* 田-style guide: a frame with dashed centre lines, like Japanese practice paper. */}
      <svg aria-hidden="true" viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full">
        <rect x="0.5" y="0.5" width="99" height="99" rx="4" fill="#15131d" stroke="#433c58" strokeWidth="1" />
        <line x1="50" y1="2" x2="50" y2="98" stroke="#433c58" strokeWidth="0.6" strokeDasharray="2 2" />
        <line x1="2" y1="50" x2="98" y2="50" stroke="#433c58" strokeWidth="0.6" strokeDasharray="2 2" />
      </svg>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={cx('relative h-full w-full touch-none rounded-[4%]', disabled ? 'cursor-default' : 'cursor-crosshair')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      />
    </div>
  );
}
