import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Disc, Sliders, RotateCcw, History } from 'lucide-react';

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

const RECENT_COLORS_STORAGE_KEY = 'quietdesk_recent_colors_v1';
const MAX_RECENT_COLORS = 8;

function loadRecentColors(initialHex: string): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_COLORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = Array.from(
          new Set(
            parsed
              .map((item) => (typeof item === 'string' ? normalizeHex(item) : null))
              .filter((item): item is string => Boolean(item))
          )
        ).slice(0, MAX_RECENT_COLORS);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch {
    // ignore storage read error
  }
  return [initialHex];
}

function saveRecentColors(colors: string[]): void {
  try {
    window.localStorage.setItem(RECENT_COLORS_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // ignore storage write error
  }
}

export function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const val = Math.max(0, Math.min(100, v)) / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

export function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToHsv(hex: string): HsvColor {
  const norm = normalizeHex(hex) || '#4A6B82';
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

interface PresetItem {
  label: string;
  color: string;
}

interface ProcreateColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  presets?: PresetItem[];
  isDark?: boolean;
  title?: string;
}

const DISC_SIZE = 176;
const INNER_DIAMETER = 110;
const INNER_RADIUS = INNER_DIAMETER / 2;

export const ProcreateColorPicker: React.FC<ProcreateColorPickerProps> = ({
  value,
  onChange,
  presets = [],
  isDark = true,
  title = 'Colors',
}) => {
  const normalizedInitial = normalizeHex(value) || '#4A6B82';
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(normalizedInitial));
  const [previousColor, setPreviousColor] = useState<string>(normalizedInitial);
  const [mode, setMode] = useState<'disc' | 'classic'>('disc');
  const [hexDraft, setHexDraft] = useState<string>(normalizedInitial);
  const [recentColors, setRecentColors] = useState<string[]>(() =>
    loadRecentColors(normalizedInitial)
  );

  const lastEmittedRef = useRef<string>(normalizedInitial);
  const ringRef = useRef<HTMLDivElement>(null);
  const discCanvasRef = useRef<HTMLCanvasElement>(null);
  const classicBoxRef = useRef<HTMLDivElement>(null);
  const dragTargetRef = useRef<'ring' | 'disc' | 'box' | null>(null);

  const recordRecentColor = useCallback((rawHex: string) => {
    const valid = normalizeHex(rawHex);
    if (!valid) return;
    setRecentColors((prev) => {
      const next = [valid, ...prev.filter((c) => c !== valid)].slice(
        0,
        MAX_RECENT_COLORS
      );
      saveRecentColors(next);
      return next;
    });
  }, []);

  // 外部传入颜色变化时同步（例如点击切换了不同分类或点击预设）
  useEffect(() => {
    const incoming = normalizeHex(value);
    if (!incoming) return;
    setHexDraft(incoming);
    if (incoming !== lastEmittedRef.current) {
      setHsv(hexToHsv(incoming));
      setPreviousColor(incoming);
      lastEmittedRef.current = incoming;
    }
  }, [value]);

  const emitHsv = useCallback(
    (next: HsvColor) => {
      const clamped: HsvColor = {
        h: ((next.h % 360) + 360) % 360,
        s: Math.max(0, Math.min(100, next.s)),
        v: Math.max(0, Math.min(100, next.v)),
      };
      setHsv(clamped);
      const hex = hsvToHex(clamped.h, clamped.s, clamped.v);
      lastEmittedRef.current = hex;
      setHexDraft(hex);
      onChange(hex);
    },
    [onChange]
  );

  // 绘制 Procreate 风格内层椭圆映射 SV 色盘（10:30 纯白，1:30 纯色，底部纯黑）
  useEffect(() => {
    if (mode !== 'disc') return;
    const canvas = discCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = INNER_DIAMETER;
    const r = size / 2;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const twoSqrt2 = 2 * Math.SQRT2;

    for (let py = 0; py < size; py++) {
      const dy = (py + 0.5 - r) / r;
      for (let px = 0; px < size; px++) {
        const dx = (px + 0.5 - r) / r;
        const distSq = dx * dx + dy * dy;
        const offset = (py * size + px) * 4;
        if (distSq > 1.02) {
          data[offset + 3] = 0;
          continue;
        }

        // 若处于边缘抗锯齿圈内，夹紧至单位圆
        let ndx = dx;
        let ndy = dy;
        if (distSq > 1) {
          const inv = 1 / Math.sqrt(distSq);
          ndx *= inv;
          ndy *= inv;
        }

        const dx2 = ndx * ndx;
        const dy2 = ndy * ndy;
        const u =
          0.5 * Math.sqrt(Math.max(0, 2 + dx2 - dy2 + twoSqrt2 * ndx)) -
          0.5 * Math.sqrt(Math.max(0, 2 + dx2 - dy2 - twoSqrt2 * ndx));
        const v =
          0.5 * Math.sqrt(Math.max(0, 2 - dx2 + dy2 + twoSqrt2 * ndy)) -
          0.5 * Math.sqrt(Math.max(0, 2 - dx2 + dy2 - twoSqrt2 * ndy));

        const s = ((u + 1) / 2) * 100;
        const val = ((1 - v) / 2) * 100;
        const [red, green, blue] = hsvToRgb(hsv.h, s, val);

        data[offset] = red;
        data[offset + 1] = green;
        data[offset + 2] = blue;
        data[offset + 3] = distSq > 0.96 ? Math.round((1.02 - distSq) / 0.06 * 255) : 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }, [hsv.h, mode]);

  const updateHueFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = ringRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      emitHsv({ ...hsv, h: Math.round(deg) % 360 });
    },
    [emitHsv, hsv]
  );

  const updateDiscSvFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = discCanvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = rect.width / 2;
      let dx = (clientX - cx) / radius;
      let dy = (clientY - cy) / radius;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        dx /= dist;
        dy /= dist;
      }

      const twoSqrt2 = 2 * Math.SQRT2;
      const dx2 = dx * dx;
      const dy2 = dy * dy;
      const u =
        0.5 * Math.sqrt(Math.max(0, 2 + dx2 - dy2 + twoSqrt2 * dx)) -
        0.5 * Math.sqrt(Math.max(0, 2 + dx2 - dy2 - twoSqrt2 * dx));
      const v =
        0.5 * Math.sqrt(Math.max(0, 2 - dx2 + dy2 + twoSqrt2 * dy)) -
        0.5 * Math.sqrt(Math.max(0, 2 - dx2 + dy2 - twoSqrt2 * dy));

      const nextS = Math.round(((u + 1) / 2) * 100);
      const nextV = Math.round(((1 - v) / 2) * 100);
      emitHsv({ ...hsv, s: nextS, v: nextV });
    },
    [emitHsv, hsv]
  );

  const updateClassicBoxFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = classicBoxRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const xRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const yRatio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      emitHsv({
        ...hsv,
        s: Math.round(xRatio * 100),
        v: Math.round((1 - yRatio) * 100),
      });
    },
    [emitHsv, hsv]
  );

  // 计算外圈色相指针位置 & 内盘 SV 指针位置
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const pureHueHex = hsvToHex(hsv.h, 100, 100);

  const applySelectedHex = useCallback(
    (hex: string, recordHistory = true) => {
      const valid = normalizeHex(hex);
      if (!valid) return;
      lastEmittedRef.current = valid;
      setHexDraft(valid);
      setHsv(hexToHsv(valid));
      onChange(valid);
      if (recordHistory) {
        recordRecentColor(valid);
      }
    },
    [onChange, recordRecentColor]
  );

  const ringRadiusMid = (DISC_SIZE / 2 + INNER_RADIUS + 11) / 2;
  const hueRad = (hsv.h * Math.PI) / 180;
  const ringThumbX = DISC_SIZE / 2 + Math.cos(hueRad) * ringRadiusMid;
  const ringThumbY = DISC_SIZE / 2 + Math.sin(hueRad) * ringRadiusMid;

  // 正向椭圆网格映射 (s, v) -> (dx, dy)
  const uNorm = (hsv.s / 100) * 2 - 1;
  const vNorm = 1 - (hsv.v / 100) * 2;
  const discNormX = uNorm * Math.sqrt(Math.max(0, 1 - 0.5 * vNorm * vNorm));
  const discNormY = vNorm * Math.sqrt(Math.max(0, 1 - 0.5 * uNorm * uNorm));
  const discThumbX = INNER_RADIUS + discNormX * (INNER_RADIUS - 2);
  const discThumbY = INNER_RADIUS + discNormY * (INNER_RADIUS - 2);

  return (
    <div
      className={`rounded-2xl border p-3 space-y-3 select-none ${
        isDark
          ? 'bg-[#2D3340] border-white/14 text-stone-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
          : 'bg-slate-50/95 border-slate-200 text-slate-800 shadow-2xs'
      }`}
    >
      {/* Procreate 风格顶部栏：标题 + 前后对比双色胶囊 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`text-[12.5px] font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {title}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md font-mono-tabular text-[10.5px] border ${
              isDark
                ? 'bg-[#343B4A] border-white/14 text-stone-100'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            {currentHex}
          </span>
        </div>

        {/* 右上角 Procreate 前后对比色块（点击左侧色块恢复上一颜色） */}
        <div
          className={`inline-flex items-center h-6 rounded-lg overflow-hidden border shadow-2xs ${
            isDark ? 'border-white/20' : 'border-slate-300'
          }`}
          title="左侧：原颜色（点击恢复） | 右侧：当前颜色"
        >
          <button
            type="button"
            onClick={() => applySelectedHex(previousColor, false)}
            style={{ backgroundColor: previousColor }}
            className="w-7 h-full relative group/prev cursor-pointer flex items-center justify-center"
            title={`恢复原颜色 ${previousColor}`}
          >
            {previousColor !== currentHex && (
              <RotateCcw className="w-2.5 h-2.5 text-white drop-shadow opacity-0 group-hover/prev:opacity-100 transition-opacity" />
            )}
          </button>
          <div
            style={{ backgroundColor: currentHex }}
            className="w-7 h-full"
            title={`当前颜色 ${currentHex}`}
          />
        </div>
      </div>

      {/* 主取色区：色轮 Disc 模式 / 经典 Classic 滑块模式 */}
      {mode === 'disc' ? (
        <div className="flex flex-col items-center py-0.5">
          <div
            ref={ringRef}
            onPointerDown={(e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const cx = rect.left + rect.width / 2;
              const cy = rect.top + rect.height / 2;
              const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
              if (dist >= INNER_RADIUS + 4) {
                dragTargetRef.current = 'ring';
                e.currentTarget.setPointerCapture(e.pointerId);
                updateHueFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerMove={(e) => {
              if (dragTargetRef.current === 'ring') {
                updateHueFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (dragTargetRef.current === 'ring') {
                dragTargetRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                recordRecentColor(lastEmittedRef.current);
              }
            }}
            onPointerCancel={() => {
              if (dragTargetRef.current === 'ring') {
                dragTargetRef.current = null;
                recordRecentColor(lastEmittedRef.current);
              }
            }}
            style={{
              width: DISC_SIZE,
              height: DISC_SIZE,
              background:
                'conic-gradient(from 90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="relative rounded-full cursor-crosshair touch-none shadow-[0_6px_20px_rgba(0,0,0,0.3)]"
          >
            {/* 中间遮罩环，形成 Procreate 标志性的色相外环与内盘间隙 */}
            <div
              style={{
                width: INNER_DIAMETER + 18,
                height: INNER_DIAMETER + 18,
              }}
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center shadow-inner ${
                isDark ? 'bg-[#1f232c]' : 'bg-slate-100'
              }`}
            >
              {/* 内层 SV 圆形色盘 */}
              <div className="relative" style={{ width: INNER_DIAMETER, height: INNER_DIAMETER }}>
                <canvas
                  ref={discCanvasRef}
                  width={INNER_DIAMETER}
                  height={INNER_DIAMETER}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    dragTargetRef.current = 'disc';
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateDiscSvFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (dragTargetRef.current === 'disc') {
                      e.stopPropagation();
                      updateDiscSvFromPointer(e.clientX, e.clientY);
                    }
                  }}
                  onPointerUp={(e) => {
                    if (dragTargetRef.current === 'disc') {
                      e.stopPropagation();
                      dragTargetRef.current = null;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      recordRecentColor(lastEmittedRef.current);
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (dragTargetRef.current === 'disc') {
                      e.stopPropagation();
                      dragTargetRef.current = null;
                      recordRecentColor(lastEmittedRef.current);
                    }
                  }}
                  className="w-full h-full rounded-full cursor-crosshair touch-none shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
                />

                {/* 内盘 SV 指示圆环 */}
                <span
                  style={{
                    left: discThumbX,
                    top: discThumbY,
                    backgroundColor: currentHex,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.65)] ring-1 ring-black/30"
                />
              </div>
            </div>

            {/* 外圈色相指示圆环 */}
            <span
              style={{
                left: ringThumbX,
                top: ringThumbY,
                backgroundColor: pureHueHex,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-white shadow-[0_1px_5px_rgba(0,0,0,0.65)] ring-1 ring-black/30"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Classic 2D 饱和度/明度矩形盘 */}
          <div
            ref={classicBoxRef}
            onPointerDown={(e) => {
              e.preventDefault();
              dragTargetRef.current = 'box';
              e.currentTarget.setPointerCapture(e.pointerId);
              updateClassicBoxFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (dragTargetRef.current === 'box') {
                updateClassicBoxFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (dragTargetRef.current === 'box') {
                dragTargetRef.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                recordRecentColor(lastEmittedRef.current);
              }
            }}
            onPointerCancel={() => {
              if (dragTargetRef.current === 'box') {
                dragTargetRef.current = null;
                recordRecentColor(lastEmittedRef.current);
              }
            }}
            style={{ backgroundColor: pureHueHex }}
            className="relative w-full h-28 rounded-xl overflow-hidden cursor-crosshair touch-none shadow-inner border border-black/20"
          >
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to right, #ffffff, transparent)' }}
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
            />
            <span
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: currentHex,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.65)] ring-1 ring-black/30"
            />
          </div>

          {/* 精简 H / S / B 滑块 + Hex 输入 */}
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span className={`w-4 font-mono-tabular font-semibold ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>H</span>
              <input
                type="range"
                min={0}
                max={359}
                value={hsv.h}
                onChange={(e) => emitHsv({ ...hsv, h: Number(e.target.value) })}
                onPointerUp={() => recordRecentColor(lastEmittedRef.current)}
                onKeyUp={() => recordRecentColor(lastEmittedRef.current)}
                style={{
                  background:
                    'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                }}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer accent-white"
              />
              <span className={`w-9 text-right font-mono-tabular ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>
                {hsv.h}°
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className={`w-4 font-mono-tabular font-semibold ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>S</span>
              <input
                type="range"
                min={0}
                max={100}
                value={hsv.s}
                onChange={(e) => emitHsv({ ...hsv, s: Number(e.target.value) })}
                onPointerUp={() => recordRecentColor(lastEmittedRef.current)}
                onKeyUp={() => recordRecentColor(lastEmittedRef.current)}
                style={{
                  background: `linear-gradient(to right, ${hsvToHex(hsv.h, 0, hsv.v)}, ${hsvToHex(hsv.h, 100, hsv.v)})`,
                }}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer accent-white"
              />
              <span className={`w-9 text-right font-mono-tabular ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>
                {hsv.s}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className={`w-4 font-mono-tabular font-semibold ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>B</span>
              <input
                type="range"
                min={0}
                max={100}
                value={hsv.v}
                onChange={(e) => emitHsv({ ...hsv, v: Number(e.target.value) })}
                onPointerUp={() => recordRecentColor(lastEmittedRef.current)}
                onKeyUp={() => recordRecentColor(lastEmittedRef.current)}
                style={{
                  background: `linear-gradient(to right, #000000, ${hsvToHex(hsv.h, hsv.s, 100)})`,
                }}
                className="flex-1 h-2 rounded-full appearance-none cursor-pointer accent-white"
              />
              <span className={`w-9 text-right font-mono-tabular ${isDark ? 'text-stone-300' : 'text-slate-600'}`}>
                {hsv.v}%
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className={`text-[10.5px] ${isDark ? 'text-stone-400' : 'text-slate-500'}`}>
                Hex 色值
              </span>
              <input
                type="text"
                value={hexDraft}
                maxLength={7}
                onChange={(e) => {
                  const val = e.target.value;
                  setHexDraft(val);
                  const valid = normalizeHex(val);
                  if (valid) {
                    lastEmittedRef.current = valid;
                    setHsv(hexToHsv(valid));
                    onChange(valid);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const valid = normalizeHex(hexDraft);
                    if (valid) recordRecentColor(valid);
                  }
                }}
                onBlur={() => {
                  const valid = normalizeHex(hexDraft);
                  if (!valid) {
                    setHexDraft(currentHex);
                  } else {
                    recordRecentColor(valid);
                  }
                }}
                className={`w-24 px-2 py-0.5 rounded-lg border font-mono-tabular text-[11px] text-center uppercase focus:outline-none ${
                  isDark
                    ? 'bg-[#343B4A] border-white/15 text-white focus:border-blue-400'
                    : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* 最近使用颜色 (Recent Colors · 最多保留最近 8 个常用颜色) */}
      <div
        className={`pt-2 border-t space-y-1.5 ${
          isDark ? 'border-white/10' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between">
          <span
            className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
              isDark ? 'text-stone-300' : 'text-slate-600'
            }`}
          >
            <History className="w-3 h-3 opacity-80" />
            <span>最近使用 (Recent)</span>
          </span>
          <div className="flex items-center gap-2">
            <span
              className={`font-mono-tabular text-[9.5px] ${
                isDark ? 'text-stone-400' : 'text-slate-400'
              }`}
            >
              {recentColors.length}/{MAX_RECENT_COLORS}
            </span>
            {recentColors.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const keep = [currentHex];
                  setRecentColors(keep);
                  saveRecentColors(keep);
                }}
                className={`text-[10px] transition-colors cursor-pointer ${
                  isDark
                    ? 'text-stone-400 hover:text-stone-200'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
                title="清空最近颜色记录（保留当前颜色）"
              >
                清空
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-8 gap-1.5">
          {recentColors.map((hex) => {
            const isSelected = currentHex.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => applySelectedHex(hex, true)}
                title={`复用最近颜色 ${hex}`}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-md mx-auto flex items-center justify-center border transition-transform cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'border-white scale-110 ring-2 ring-blue-400/75'
                      : 'border-slate-900 scale-110 ring-2 ring-blue-500/45'
                    : isDark
                    ? 'border-white/25 hover:scale-105'
                    : 'border-black/15 hover:scale-105'
                }`}
              >
                {isSelected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white ring-1 ring-black/45 shadow-2xs" />
                )}
              </button>
            );
          })}
          {Array.from({
            length: Math.max(0, MAX_RECENT_COLORS - recentColors.length),
          }).map((_, idx) => (
            <span
              key={`empty-slot-${idx}`}
              aria-hidden="true"
              className={`w-6 h-6 rounded-md mx-auto border border-dashed ${
                isDark
                  ? 'border-white/10 bg-white/[0.02]'
                  : 'border-slate-200 bg-slate-100/60'
              }`}
            />
          ))}
        </div>
      </div>

      {/* 底部推荐调色盘色块（快速点选） */}
      {presets.length > 0 && (
        <div className={`pt-2 border-t space-y-1.5 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
          <div className="grid grid-cols-6 gap-1.5">
            {presets.map((preset) => {
              const isSelected = currentHex.toLowerCase() === preset.color.toLowerCase();
              return (
                <button
                  key={preset.color}
                  type="button"
                  onClick={() => applySelectedHex(preset.color, true)}
                  title={`${preset.label} (${preset.color})`}
                  style={{ backgroundColor: preset.color }}
                  className={`w-6 h-6 rounded-md mx-auto flex items-center justify-center border transition-transform cursor-pointer ${
                    isSelected
                      ? isDark
                        ? 'border-white scale-110 ring-2 ring-blue-400/70'
                        : 'border-slate-900 scale-110 ring-2 ring-blue-500/40'
                      : isDark
                      ? 'border-white/25 hover:scale-105'
                      : 'border-black/15 hover:scale-105'
                  }`}
                >
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white ring-1 ring-black/45 shadow-2xs" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Procreate 底部简洁双模式切换条 (Disc / Classic) */}
      <div className={`grid grid-cols-2 gap-1 pt-1 border-t ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
        <button
          type="button"
          onClick={() => setMode('disc')}
          className={`py-1 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            mode === 'disc'
              ? isDark
                ? 'bg-blue-500/25 text-blue-300 border border-blue-400/40'
                : 'bg-blue-50 text-blue-700 border border-blue-200'
              : isDark
              ? 'text-stone-400 hover:text-stone-200 hover:bg-white/5'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Disc className="w-3 h-3" />
          <span>色轮 Disc</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('classic')}
          className={`py-1 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            mode === 'classic'
              ? isDark
                ? 'bg-blue-500/25 text-blue-300 border border-blue-400/40'
                : 'bg-blue-50 text-blue-700 border border-blue-200'
              : isDark
              ? 'text-stone-400 hover:text-stone-200 hover:bg-white/5'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-3 h-3" />
          <span>精调 Value</span>
        </button>
      </div>
    </div>
  );
};
