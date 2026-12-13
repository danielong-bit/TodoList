import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Fish,
  Headphones,
  Heart,
  Keyboard,
  MousePointerClick,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  WIDGET_FREE_SPRING,
  integrateSpring1D,
  projectMomentum,
} from '../utils/fluidSpring';
import { KuroCatEngine } from '../kurocat/engine/catEngine';
import type {
  CollarColorId,
  KuroCatEngine3D,
} from '../kurocat/engine/catEngine3d';
import type { HandoverStageHost } from '../kurocat/engine/handoverStage';
import { BUILTIN_WEB_CATS } from '../kurocat/engine/builtinCats';
import { catAudio } from '../kurocat/engine/audio';
import { keyboardEventToVk } from '../kurocat/engine/webKeyMap';
import type { KeyboardLayoutId } from '../kurocat/engine/keyboardLayout';
import {
  DEFAULT_TAIL_KEY_IDS,
  type KeyboardOrientation,
  type TailKeyMode,
} from '../kurocat/engine/tailKeyTypes';
import {
  TREAT_FLAVOR_LIST,
  type TreatFlavor,
} from '../kurocat/engine/treatTypes';

export interface KuroCatPrefs {
  visible: boolean;
  skinId: string;
  renderMode: '3d' | '2d';
  keyboardLayout: KeyboardLayoutId;
  keyboardOrientation: KeyboardOrientation;
  whiteKeyboard: boolean;
  headphones: boolean;
  collar: CollarColorId;
  showKeyBubbles: boolean;
  privacyMode: boolean;
  audioEnabled: boolean;
  tailKeyMode: TailKeyMode;
  clickThrough: boolean;
  scale: number;
  x: number | null;
  y: number | null;
}

const STORAGE_KEY = 'qd_kurocat_official_v1';

export const DEFAULT_KUROCAT_PREFS: KuroCatPrefs = {
  visible: true,
  skinId: 'black',
  renderMode: '3d',
  keyboardLayout: '65',
  keyboardOrientation: 'viewer',
  whiteKeyboard: false,
  headphones: false,
  collar: 'none',
  showKeyBubbles: true,
  privacyMode: false,
  audioEnabled: false,
  tailKeyMode: 'smart',
  clickThrough: false,
  scale: 0.92,
  x: null,
  y: null,
};

export function loadKuroCatPrefs(): KuroCatPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_KUROCAT_PREFS;
    const parsed = JSON.parse(raw) as Partial<KuroCatPrefs> & {
      _orientV2?: boolean;
    };
    const validSkin = BUILTIN_WEB_CATS.some((c) => c.id === parsed.skinId)
      ? (parsed.skinId as string)
      : DEFAULT_KUROCAT_PREFS.skinId;
    const validLayout: KeyboardLayoutId =
      parsed.keyboardLayout === '65' ||
      parsed.keyboardLayout === '98' ||
      parsed.keyboardLayout === '108' ||
      parsed.keyboardLayout === 'macbook'
        ? parsed.keyboardLayout
        : DEFAULT_KUROCAT_PREFS.keyboardLayout;
    const validOrient: KeyboardOrientation = !parsed._orientV2
      ? 'viewer'
      : parsed.keyboardOrientation === 'cat'
      ? 'cat'
      : 'viewer';
    const validCollar: CollarColorId =
      parsed.collar === 'red' ||
      parsed.collar === 'blue' ||
      parsed.collar === 'pink' ||
      parsed.collar === 'green'
        ? parsed.collar
        : 'none';
    const validTail: TailKeyMode =
      parsed.tailKeyMode === 'off' ||
      parsed.tailKeyMode === 'edge' ||
      parsed.tailKeyMode === 'custom'
        ? parsed.tailKeyMode
        : 'smart';
    return {
      ...DEFAULT_KUROCAT_PREFS,
      ...parsed,
      skinId: validSkin,
      renderMode: parsed.renderMode === '2d' ? '2d' : '3d',
      keyboardLayout: validLayout,
      keyboardOrientation: validOrient,
      collar: validCollar,
      tailKeyMode: validTail,
      scale:
        typeof parsed.scale === 'number'
          ? Math.max(0.65, Math.min(1.35, parsed.scale))
          : DEFAULT_KUROCAT_PREFS.scale,
    };
  } catch {
    return DEFAULT_KUROCAT_PREFS;
  }
}

export function saveKuroCatPrefs(prefs: KuroCatPrefs): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...prefs, _orientV2: true })
    );
  } catch {
    // ignore storage quota errors
  }
}

interface KuroCatCompanionProps {
  mode?: 'buoy' | 'floating';
  prefs: KuroCatPrefs;
  onChangePrefs: React.Dispatch<React.SetStateAction<KuroCatPrefs>>;
  isDarkGlass: boolean;
  isFocusRunning?: boolean;
  focusClockText?: string | null;
  uncompletedCount?: number;
  todayCompletedCount?: number;
  soundEnabled?: boolean;
  /** Buoy mode callbacks */
  onBuoyDragMouseDown?: (e: React.MouseEvent<HTMLElement>) => void;
  onExpandBuoy?: () => void;
  buoySpeechText?: string | null;
}

const KEYBOARD_LAYOUT_OPTIONS: { id: KeyboardLayoutId; label: string }[] = [
  { id: '65', label: '65%' },
  { id: '98', label: '98%' },
  { id: '108', label: '108' },
  { id: 'macbook', label: 'MacBook' },
];

const COLLAR_OPTIONS: { id: CollarColorId; label: string; dot: string }[] = [
  { id: 'none', label: '无', dot: 'transparent' },
  { id: 'red', label: '红', dot: '#dc2626' },
  { id: 'blue', label: '蓝', dot: '#2563eb' },
  { id: 'pink', label: '粉', dot: '#ec4899' },
  { id: 'green', label: '绿', dot: '#16a34a' },
];

export const KuroCatCompanion: React.FC<KuroCatCompanionProps> = ({
  mode = 'floating',
  prefs,
  onChangePrefs,
  isDarkGlass,
  isFocusRunning = false,
  focusClockText = null,
  uncompletedCount = 0,
  todayCompletedCount = 0,
  onBuoyDragMouseDown,
  onExpandBuoy,
  buoySpeechText = null,
}) => {
  const isBuoy = mode === 'buoy';
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3dWrapRef = useRef<HTMLDivElement | null>(null);

  const engine2dRef = useRef<KuroCatEngine | null>(null);
  const engine3dRef = useRef<KuroCatEngine3D | null>(null);
  const engine3dLoadingRef = useRef(false);
  const applied3dSkinIdRef = useRef<string | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [engine3dReady, setEngine3dReady] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [orbitMode, setOrbitMode] = useState(false);
  const [activeTreat, setActiveTreat] = useState<TreatFlavor | null>(null);

  // Rock-solid hover & popover visibility (zero gap + leave-delay timer)
  const [isControlsVisible, setIsControlsVisible] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isExtrasOpen, setIsExtrasOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  }>({ left: 16, top: 16, maxHeight: 420 });
  const hideTimerRef = useRef<number | null>(null);

  const isOrbitDraggingRef = useRef(false);
  const orbitLastPosRef = useRef({ x: 0, y: 0 });

  const skin = useMemo(
    () =>
      BUILTIN_WEB_CATS.find((c) => c.id === prefs.skinId) ??
      BUILTIN_WEB_CATS[0],
    [prefs.skinId]
  );
  const skinRef = useRef(skin);
  skinRef.current = skin;

  // dafeiyu is 2D-only in official KuroCat
  const effectiveRenderMode: '3d' | '2d' =
    skin.id === 'dafeiyu' || webglFailed ? '2d' : prefs.renderMode;

  const effectivePrivacy = prefs.privacyMode || isPasswordFocused;

  // Stage dimensions scaled cleanly from official KuroCat proportions
  const stageW = Math.round(252 * prefs.scale);
  const stageH = Math.round(212 * prefs.scale);

  // Floating-mode position & fluid spring drag
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof prefs.x === 'number' && typeof prefs.y === 'number') {
      return { x: prefs.x, y: prefs.y };
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return {
      x: Math.max(18, vw - stageW - 28),
      y: Math.max(18, vh - stageH - 108),
    };
  });
  const posRef = useRef(pos);
  posRef.current = pos;
  const springRafRef = useRef<number | null>(null);
  const [isFloatingDragging, setIsFloatingDragging] = useState(false);
  const floatingDragRef = useRef({
    active: false,
    startMouseX: 0,
    startMouseY: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    vx: 0,
    vy: 0,
  });

  // Hover toolbar open/close helpers — NEVER closes prematurely
  const openControls = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setIsControlsVisible(true);
  }, []);

  const scheduleHideControls = useCallback(() => {
    if (isSettingsOpen) return;
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setIsControlsVisible(false);
      hideTimerRef.current = null;
    }, 450);
  }, [isSettingsOpen]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      if (springRafRef.current !== null) {
        window.cancelAnimationFrame(springRafRef.current);
      }
    };
  }, []);

  // Compute viewport-clamped popover coordinates so it NEVER clips off-screen
  const computeClampedPopover = useCallback(() => {
    const rect = rootRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(296, vw - 24);
    const estH = isExtrasOpen ? 460 : 340;
    const margin = 12;

    if (!rect) {
      setPopoverCoords({
        left: Math.max(margin, vw - popW - margin),
        top: Math.max(margin, vh - estH - margin),
        maxHeight: Math.max(220, vh - margin * 2),
      });
      return;
    }

    const centeredLeft = rect.left + rect.width / 2 - popW / 2;
    const clampedLeft = Math.max(margin, Math.min(vw - popW - margin, centeredLeft));

    const spaceAbove = rect.top - margin - 46;
    const spaceBelow = vh - rect.bottom - margin - 10;

    let top: number;
    let maxHeight: number;
    if (spaceAbove >= estH || spaceAbove >= spaceBelow) {
      maxHeight = Math.max(220, Math.min(vh - margin * 2, Math.max(spaceAbove, 260)));
      const useH = Math.min(estH, maxHeight);
      top = Math.max(margin, rect.top - useH - 44);
    } else {
      top = Math.min(vh - 240, rect.bottom + 8);
      maxHeight = Math.max(220, vh - top - margin);
    }

    setPopoverCoords({
      left: Math.round(clampedLeft),
      top: Math.round(top),
      maxHeight: Math.round(Math.min(maxHeight, vh - margin * 2)),
    });
  }, [isExtrasOpen]);

  const toggleSettings = useCallback(
    (force?: boolean) => {
      setIsSettingsOpen((prev) => {
        const next = typeof force === 'boolean' ? force : !prev;
        if (next) {
          if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
          }
          setIsControlsVisible(true);
          computeClampedPopover();
        }
        return next;
      });
    },
    [computeClampedPopover]
  );

  useEffect(() => {
    if (!isSettingsOpen) return;
    computeClampedPopover();
    window.addEventListener('resize', computeClampedPopover);
    return () => window.removeEventListener('resize', computeClampedPopover);
  }, [isSettingsOpen, isExtrasOpen, pos.x, pos.y, computeClampedPopover]);

  // Close settings popover on outside click or Escape
  useEffect(() => {
    if (!isSettingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsSettingsOpen(false);
        setIsControlsVisible(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSettingsOpen]);

  // Keep floating position within viewport on resize
  useEffect(() => {
    if (isBuoy) return;
    const clampToViewport = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setPos((cur) => ({
        x: Math.max(10, Math.min(vw - stageW - 10, cur.x)),
        y: Math.max(10, Math.min(vh - stageH - 80, cur.y)),
      }));
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [isBuoy, stageW, stageH]);

  // Apply non-skin settings without interrupting an active 3D handover (炸毛换班) animation
  const applySettingsToEngines = useCallback(() => {
    const e2 = engine2dRef.current;
    if (e2) {
      e2.setKeyboardConfig(
        prefs.keyboardLayout,
        prefs.keyboardOrientation,
        prefs.whiteKeyboard
      );
      e2.setHeadphones(prefs.headphones);
      e2.setTailKeyConfig(prefs.tailKeyMode, DEFAULT_TAIL_KEY_IDS);
      e2.setPrivacyMode(effectivePrivacy);
      e2.showKeyBubbles = prefs.showKeyBubbles;
      e2.setRenderScale(1);
    }
    const e3 = engine3dRef.current;
    if (e3) {
      if (!e3.isHandoverActive()) {
        e3.setRenderStyle('3d');
      }
      e3.setCollar(prefs.collar);
      e3.setHeadphones(prefs.headphones);
      e3.setKeyboardConfig(
        prefs.keyboardLayout,
        prefs.keyboardOrientation,
        prefs.whiteKeyboard
      );
      e3.setTailKeyConfig(prefs.tailKeyMode, DEFAULT_TAIL_KEY_IDS);
      e3.setPrivacyMode(effectivePrivacy);
      e3.showKeyBubbles = prefs.showKeyBubbles;
      e3.setRenderScale(1);
    }
    catAudio.setEnabled(prefs.audioEnabled);
  }, [
    prefs.keyboardLayout,
    prefs.keyboardOrientation,
    prefs.whiteKeyboard,
    prefs.headphones,
    prefs.collar,
    prefs.tailKeyMode,
    prefs.showKeyBubbles,
    prefs.audioEnabled,
    effectivePrivacy,
  ]);

  // Mount official 2D KuroCatEngine once
  useEffect(() => {
    if (!isBuoy && !prefs.visible) return;
    const c2 = canvas2dRef.current;
    if (!c2) return;

    const eng2 = new KuroCatEngine(c2, { embedded: true });
    engine2dRef.current = eng2;
    eng2.setCatAppearance(skinRef.current.id, skinRef.current);
    applySettingsToEngines();

    return () => {
      eng2.stop();
      engine2dRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBuoy, prefs.visible]);

  // Lazily mount official 3D KuroCatEngine3D with full wide-stage HandoverStageHost (换猫炸毛交接)
  useEffect(() => {
    if (!isBuoy && !prefs.visible) return;
    let cancelled = false;

    if (
      effectiveRenderMode === '3d' &&
      !engine3dRef.current &&
      !engine3dLoadingRef.current &&
      !webglFailed
    ) {
      engine3dLoadingRef.current = true;
      import('../kurocat/engine/catEngine3d')
        .then(({ KuroCatEngine3D }) => {
          if (cancelled) return;
          const c3 = canvas3dRef.current;
          if (!c3) return;
          try {
            const stageHost: HandoverStageHost = {
              async begin() {
                const stageEl = stageRef.current;
                const wrapEl = canvas3dWrapRef.current;
                if (!stageEl || !wrapEl) {
                  throw new Error('Stage container unavailable');
                }
                const rect = stageEl.getBoundingClientRect();
                const baseWidth = Math.max(1, Math.round(rect.width));
                const baseHeight = Math.max(1, Math.round(rect.height));
                const availRight = Math.max(
                  0,
                  Math.floor(window.innerWidth - rect.right - 8)
                );
                const availLeft = Math.max(0, Math.floor(rect.left - 8));
                const availTop = Math.max(0, Math.floor(rect.top - 8));

                const extraRight = Math.min(
                  Math.round(baseWidth * 1.15),
                  availRight
                );
                const extraLeft = Math.min(
                  Math.round(baseWidth * 0.25),
                  availLeft
                );
                const extraTop = Math.min(
                  Math.round(baseHeight * 0.22),
                  availTop
                );

                const width = baseWidth + extraLeft + extraRight;
                const height = baseHeight + extraTop;
                wrapEl.style.left = `${-extraLeft}px`;
                wrapEl.style.top = `${-extraTop}px`;
                wrapEl.style.width = `${width}px`;
                wrapEl.style.height = `${height}px`;

                return {
                  baseWidth,
                  baseHeight,
                  width,
                  height,
                  offsetX: extraLeft,
                  offsetY: extraTop,
                };
              },
              async end() {
                const wrapEl = canvas3dWrapRef.current;
                if (wrapEl) {
                  wrapEl.style.left = '0px';
                  wrapEl.style.top = '0px';
                  wrapEl.style.width = '100%';
                  wrapEl.style.height = '100%';
                }
              },
            };

            const eng3 = new KuroCatEngine3D(c3, {
              embedded: false,
              stageHost,
            });
            engine3dRef.current = eng3;
            eng3.setRenderStyle('3d');
            eng3.setCatSkin(skinRef.current);
            applied3dSkinIdRef.current = skinRef.current.id;
            setEngine3dReady(true);
            applySettingsToEngines();
            eng3.resize();
            eng3.start();
          } catch (err) {
            console.warn('[KuroCat] WebGL 3D init failed, using 2D:', err);
            setWebglFailed(true);
          } finally {
            engine3dLoadingRef.current = false;
          }
        })
        .catch((err) => {
          console.warn('[KuroCat] Failed to load 3D engine:', err);
          if (!cancelled) setWebglFailed(true);
          engine3dLoadingRef.current = false;
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isBuoy, prefs.visible, effectiveRenderMode, webglFailed, applySettingsToEngines]);

  // Cleanly dispose 3D WebGL context on unmount or when floating pet hides
  useEffect(() => {
    return () => {
      if (engine3dRef.current) {
        engine3dRef.current.dispose();
        engine3dRef.current = null;
        applied3dSkinIdRef.current = null;
        setEngine3dReady(false);
      }
      if (canvas3dWrapRef.current) {
        canvas3dWrapRef.current.style.left = '0px';
        canvas3dWrapRef.current.style.top = '0px';
        canvas3dWrapRef.current.style.width = '100%';
        canvas3dWrapRef.current.style.height = '100%';
      }
      catAudio.setEnabled(false);
    };
  }, [isBuoy, prefs.visible]);

  // Sync non-skin prefs to live engines whenever any setting changes
  useEffect(() => {
    applySettingsToEngines();
  }, [applySettingsToEngines]);

  // Trigger official 3D "换猫炸毛抢座 (transitionToSkin)" animation whenever skin changes!
  useEffect(() => {
    const e2 = engine2dRef.current;
    if (e2) {
      e2.setCatAppearance(skin.id, skin);
    }
    const e3 = engine3dRef.current;
    if (e3 && engine3dReady) {
      if (applied3dSkinIdRef.current !== skin.id) {
        const prevId = applied3dSkinIdRef.current;
        applied3dSkinIdRef.current = skin.id;
        if (prevId !== null && effectiveRenderMode === '3d') {
          e3.transitionToSkin(skin);
        } else {
          e3.setCatSkin(skin);
        }
      }
    }
  }, [skin, effectiveRenderMode, engine3dReady]);

  // Switch active render loop cleanly between 3D and 2D (exact upstream pattern)
  useEffect(() => {
    if (!isBuoy && !prefs.visible) return;
    const e2 = engine2dRef.current;
    const e3 = engine3dRef.current;
    const use3d = effectiveRenderMode === '3d' && Boolean(e3) && engine3dReady;

    if (use3d && e3) {
      e2?.stop();
      e3.resize();
      e3.start();
    } else if (e2) {
      e3?.stop();
      e2.resize();
      e2.start();
    }
  }, [isBuoy, prefs.visible, effectiveRenderMode, engine3dReady, stageW, stageH]);

  // Keep canvas resolution crisp whenever stage resizes
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      engine2dRef.current?.resize();
      engine3dRef.current?.resize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isBuoy, prefs.visible]);

  // Celebrate when todayCompletedCount increases
  const prevCompletedRef = useRef(todayCompletedCount);
  useEffect(() => {
    if (todayCompletedCount > prevCompletedRef.current) {
      if (effectiveRenderMode === '3d' && engine3dRef.current) {
        engine3dRef.current.triggerHappyDemo(2.8);
      } else {
        engine2dRef.current?.triggerHappyDemo(2800);
      }
    }
    prevCompletedRef.current = todayCompletedCount;
  }, [todayCompletedCount, effectiveRenderMode]);

  // Global keyboard, password-privacy, mouse & wheel listeners wired directly to the official engine
  useEffect(() => {
    if (!isBuoy && !prefs.visible) return;

    const getActiveEngine = () =>
      effectiveRenderMode === '3d' && engine3dRef.current
        ? { kind: '3d' as const, eng: engine3dRef.current }
        : engine2dRef.current
        ? { kind: '2d' as const, eng: engine2dRef.current }
        : null;

    const isPasswordTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement && el.type === 'password';

    const onKeyDown = (e: KeyboardEvent) => {
      if (isPasswordTarget(e.target) || effectivePrivacy) {
        const active = getActiveEngine();
        if (active && !e.repeat) {
          active.eng.onPrivacyTyping();
        }
        return;
      }
      const vk = keyboardEventToVk(e);
      if (vk === null) return;
      const active = getActiveEngine();
      active?.eng.onKeyDown(vk, e.repeat);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const vk = keyboardEventToVk(e);
      if (vk === null) return;
      const active = getActiveEngine();
      active?.eng.onKeyUp(vk);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isPasswordTarget(e.target)) {
        setIsPasswordFocused(true);
      }
    };

    const onFocusOut = (e: FocusEvent) => {
      if (isPasswordTarget(e.target)) {
        setIsPasswordFocused(false);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Handle 3D orbit drag first
      if (isOrbitDraggingRef.current && engine3dRef.current) {
        const dx = e.clientX - orbitLastPosRef.current.x;
        const dy = e.clientY - orbitLastPosRef.current.y;
        orbitLastPosRef.current = { x: e.clientX, y: e.clientY };
        engine3dRef.current.addOrbitDelta(dx * 0.45, -dy * 0.35);
        return;
      }

      const stage = stageRef.current;
      const rect = stage?.getBoundingClientRect();
      const inside = Boolean(
        rect &&
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
      );

      const nx = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      const ny = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));

      if (effectiveRenderMode === '3d' && engine3dRef.current) {
        engine3dRef.current.onGlobalMouseMove(nx, ny);
        engine3dRef.current.onPointerMove(
          e.clientX,
          e.clientY,
          inside,
          !orbitMode
        );
      } else if (engine2dRef.current && rect && rect.width > 0 && rect.height > 0) {
        const e2 = engine2dRef.current;
        e2.onGlobalMouseMove(nx, ny);
        e2.onPointerSpeedSample(e.clientX / 1440, e.clientY / 1440);
        const logical = e2.getLogicalSize();
        const relX = ((e.clientX - rect.left) / rect.width) * logical.w;
        const relY = ((e.clientY - rect.top) / rect.height) * logical.h;
        e2.onWindowCursor(relX, relY, inside);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const btn = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
      const active = getActiveEngine();
      active?.eng.onMouseDown(btn);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isOrbitDraggingRef.current) {
        isOrbitDraggingRef.current = false;
      }
      const btn = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
      const active = getActiveEngine();
      active?.eng.onMouseUp(btn);
    };

    const onWheel = (e: WheelEvent) => {
      const active = getActiveEngine();
      active?.eng.onMouseWheel(e.deltaY);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [isBuoy, prefs.visible, effectiveRenderMode, effectivePrivacy, orbitMode]);

  // Floating-mode smooth spring drag handler
  const handleFloatingMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (orbitMode && effectiveRenderMode === '3d') {
      e.preventDefault();
      e.stopPropagation();
      isOrbitDraggingRef.current = true;
      orbitLastPosRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (isBuoy) {
      onBuoyDragMouseDown?.(e);
      return;
    }

    if (prefs.clickThrough) return;
    e.preventDefault();
    if (springRafRef.current !== null) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }

    const now = performance.now();
    floatingDragRef.current = {
      active: true,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startX: posRef.current.x,
      startY: posRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: now,
      vx: 0,
      vy: 0,
    };
    setIsFloatingDragging(true);

    const onMove = (ev: MouseEvent) => {
      const d = floatingDragRef.current;
      if (!d.active) return;
      const t = performance.now();
      const dt = Math.max(0.008, (t - d.lastT) / 1000);
      d.vx = d.vx * 0.55 + ((ev.clientX - d.lastX) / dt) * 0.45;
      d.vy = d.vy * 0.55 + ((ev.clientY - d.lastY) / dt) * 0.45;
      d.lastX = ev.clientX;
      d.lastY = ev.clientY;
      d.lastT = t;

      const nx = d.startX + (ev.clientX - d.startMouseX);
      const ny = d.startY + (ev.clientY - d.startMouseY);
      setPos({ x: nx, y: ny });
    };

    const onUp = () => {
      const d = floatingDragRef.current;
      d.active = false;
      setIsFloatingDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const projX = posRef.current.x + projectMomentum(d.vx, 0.992);
      const projY = posRef.current.y + projectMomentum(d.vy, 0.992);
      const targetX = Math.max(10, Math.min(vw - stageW - 10, projX));
      const targetY = Math.max(10, Math.min(vh - stageH - 80, projY));

      let curX = posRef.current.x;
      let curY = posRef.current.y;
      let velX = d.vx;
      let velY = d.vy;
      let lastT = performance.now();

      const step = (tNow: number) => {
        const dt = (tNow - lastT) / 1000;
        lastT = tNow;
        const sx = integrateSpring1D(curX, velX, targetX, WIDGET_FREE_SPRING, dt);
        const sy = integrateSpring1D(curY, velY, targetY, WIDGET_FREE_SPRING, dt);
        curX = sx.position;
        velX = sx.velocity;
        curY = sy.position;
        velY = sy.velocity;
        setPos({ x: curX, y: curY });

        const done =
          Math.abs(curX - targetX) < 0.4 &&
          Math.abs(curY - targetY) < 0.4 &&
          Math.abs(velX) < 4 &&
          Math.abs(velY) < 4;
        if (!done) {
          springRafRef.current = window.requestAnimationFrame(step);
        } else {
          springRafRef.current = null;
          setPos({ x: targetX, y: targetY });
          onChangePrefs((prev) => ({
            ...prev,
            x: Math.round(targetX),
            y: Math.round(targetY),
          }));
        }
      };

      springRafRef.current = window.requestAnimationFrame(step);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Trigger emotion demos on the active official engine
  const triggerEmotion = (
    kind: 'happy' | 'curious' | 'cross' | 'sleep' | 'boop' | 'tailPoke'
  ) => {
    const e3 = effectiveRenderMode === '3d' ? engine3dRef.current : null;
    const e2 = engine2dRef.current;
    if (e3) {
      if (kind === 'happy') e3.triggerHappyDemo(2.8);
      else if (kind === 'curious') e3.triggerCuriousDemo(3.6);
      else if (kind === 'cross') e3.triggerCrossDemo();
      else if (kind === 'sleep') e3.triggerSleepDemo();
      else if (kind === 'boop') e3.triggerBoopDemo();
      else if (kind === 'tailPoke') e3.triggerTailPokeDemo();
    } else if (e2) {
      if (kind === 'happy') e2.triggerHappyDemo(2800);
      else if (kind === 'curious') e2.triggerCuriousDemo(3600);
      else if (kind === 'cross') e2.triggerCrossDemo();
      else if (kind === 'sleep') e2.triggerSleepDemo();
      else if (kind === 'boop') e2.triggerBoopDemo();
      else if (kind === 'tailPoke') e2.triggerTailPokeDemo();
    }
  };

  const toggleTreat = (flavor: TreatFlavor) => {
    const e3 = effectiveRenderMode === '3d' ? engine3dRef.current : null;
    const e2 = engine2dRef.current;
    if (activeTreat === flavor) {
      e3?.stopTreatMode();
      e2?.stopTreatMode();
      setActiveTreat(null);
    } else {
      e3?.startTreatMode(flavor);
      e2?.startTreatMode(flavor);
      setActiveTreat(flavor);
    }
  };

  if (!isBuoy && !prefs.visible) return null;

  const surfaceCls = isDarkGlass
    ? 'bg-[#252A36]/96 border-white/14 text-stone-100 shadow-[0_18px_46px_rgba(0,0,0,0.52)]'
    : 'bg-white/95 border-stone-200/90 text-stone-800 shadow-[0_14px_38px_rgba(15,23,42,0.18)]';

  const toolbarVisible = isControlsVisible || isSettingsOpen;
  const show3dCanvas = effectiveRenderMode === '3d' && engine3dReady && !webglFailed;

  const containerStyle: React.CSSProperties = isBuoy
    ? { width: stageW }
    : {
        left: `${Math.round(pos.x)}px`,
        top: `${Math.round(pos.y)}px`,
        width: stageW,
      };

  return (
    <div
      ref={rootRef}
      style={containerStyle}
      onMouseEnter={openControls}
      onMouseLeave={scheduleHideControls}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleSettings(true);
      }}
      className={`${
        isBuoy ? 'relative' : 'fixed z-[46]'
      } select-none flex flex-col items-center ${
        !isBuoy && prefs.clickThrough ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* 顶部零缝隙悬浮工具栏（带 8px 隐形触碰桥 pb-2 + 450ms 离开防抖，鼠标移上去绝不意外关闭！） */}
      {(isBuoy || !prefs.clickThrough) && (
        <div
          onMouseEnter={openControls}
          onMouseLeave={scheduleHideControls}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-full left-1/2 -translate-x-1/2 pb-2 z-40 transition-all duration-150 ${
            toolbarVisible
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-1 pointer-events-none'
          }`}
        >
          <div
            className={`flex items-center gap-0.5 px-1.5 py-1 rounded-full border backdrop-blur-xl whitespace-nowrap ${surfaceCls}`}
          >
            {/* 3D / 2D 切换 */}
            <button
              type="button"
              disabled={skin.id === 'dafeiyu' || webglFailed}
              onClick={() =>
                onChangePrefs((prev) => ({
                  ...prev,
                  renderMode: prev.renderMode === '3d' ? '2d' : '3d',
                }))
              }
              title={
                skin.id === 'dafeiyu'
                  ? '大肥鱼为 2D 专属形象'
                  : effectiveRenderMode === '3d'
                  ? '切换 2D 矢量模式'
                  : '切换 3D 毛绒模式'
              }
              className={`px-2 py-1 rounded-full text-[10.5px] font-bold tracking-tight transition-colors cursor-pointer disabled:opacity-45 ${
                effectiveRenderMode === '3d'
                  ? isDarkGlass
                    ? 'bg-emerald-500/22 text-emerald-300'
                    : 'bg-emerald-500/15 text-emerald-700'
                  : isDarkGlass
                  ? 'hover:bg-white/10 text-stone-200'
                  : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              {effectiveRenderMode === '3d' ? '3D' : '2D'}
            </button>

            {/* 摸摸 / 开心 */}
            <button
              type="button"
              onClick={() => triggerEmotion('happy')}
              title="摸摸猫猫"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                isDarkGlass ? 'hover:bg-white/10 text-rose-300' : 'hover:bg-rose-50 text-rose-600'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
            </button>

            {/* 密码隐私遮眼模式 */}
            <button
              type="button"
              onClick={() =>
                onChangePrefs((prev) => ({
                  ...prev,
                  privacyMode: !prev.privacyMode,
                }))
              }
              title={effectivePrivacy ? '关闭遮眼隐私模式' : '开启隐私模式（自动捂眼不看密码）'}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                effectivePrivacy
                  ? isDarkGlass
                    ? 'bg-teal-500/25 text-teal-300'
                    : 'bg-teal-500/15 text-teal-700'
                  : isDarkGlass
                  ? 'hover:bg-white/10 text-stone-200'
                  : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              {effectivePrivacy ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>

            {/* 3D 360° 视角旋转开关 */}
            {effectiveRenderMode === '3d' && (
              <button
                type="button"
                onClick={() => setOrbitMode((v) => !v)}
                title={orbitMode ? '退出 360° 视角旋转' : '360° 拖拽旋转视角'}
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  orbitMode
                    ? isDarkGlass
                      ? 'bg-sky-500/25 text-sky-300'
                      : 'bg-sky-500/15 text-sky-700'
                    : isDarkGlass
                    ? 'hover:bg-white/10 text-stone-200'
                    : 'hover:bg-stone-100 text-stone-700'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
              </button>
            )}

            {/* 呼噜声效 */}
            <button
              type="button"
              onClick={() =>
                onChangePrefs((prev) => ({
                  ...prev,
                  audioEnabled: !prev.audioEnabled,
                }))
              }
              title={prefs.audioEnabled ? '静音呼噜音效' : '开启官方呼噜音效'}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                prefs.audioEnabled
                  ? isDarkGlass
                    ? 'bg-amber-500/22 text-amber-300'
                    : 'bg-amber-500/15 text-amber-700'
                  : isDarkGlass
                  ? 'hover:bg-white/10 text-stone-200'
                  : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              {prefs.audioEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            {/* 穿透模式（仅悬浮模式） */}
            {!isBuoy && (
              <button
                type="button"
                onClick={() =>
                  onChangePrefs((prev) => ({ ...prev, clickThrough: true }))
                }
                title="鼠标穿透（可在底部 Dock 恢复）"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  isDarkGlass ? 'hover:bg-white/10 text-stone-200' : 'hover:bg-stone-100 text-stone-700'
                }`}
              >
                <MousePointerClick className="w-3.5 h-3.5" />
              </button>
            )}

            {/* 设置面板按钮 */}
            <button
              type="button"
              onClick={() => toggleSettings()}
              title="KuroCat 全部外观与键盘设置"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                isSettingsOpen
                  ? isDarkGlass
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'bg-amber-500/15 text-amber-700'
                  : isDarkGlass
                  ? 'hover:bg-white/10 text-stone-200'
                  : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {/* 仅在独立悬浮模式下提供关闭按钮 */}
            {!isBuoy && (
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onChangePrefs((prev) => ({ ...prev, visible: false }));
                }}
                title="收起悬浮桌宠"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  isDarkGlass ? 'hover:bg-white/10 text-stone-300' : 'hover:bg-stone-100 text-stone-600'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 可选台词气泡（放于右侧，永不与顶部工具栏重叠） */}
      {buoySpeechText && !isSettingsOpen && (
        <div
          className={`pointer-events-none absolute -top-2 left-full ml-1 z-30 max-w-[168px] px-2.5 py-1 rounded-xl border text-[11px] font-medium leading-snug backdrop-blur-xl shadow-lg ${surfaceCls}`}
        >
          {buoySpeechText}
        </div>
      )}

      {/* 官方 KuroCat 双引擎画布舞台（3D Three.js + 2D Canvas，原汁原味无重构） */}
      <div
        ref={stageRef}
        style={{ width: stageW, height: stageH }}
        onMouseDown={handleFloatingMouseDown}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (orbitMode && effectiveRenderMode === '3d') {
            engine3dRef.current?.resetOrbit();
            return;
          }
          if (isBuoy) {
            onExpandBuoy?.();
          } else {
            triggerEmotion('boop');
          }
        }}
        title={
          orbitMode
            ? '按住拖动 360° 旋转视角 · 双击重置视角'
            : isBuoy
            ? '按住拖动位置 · 双击或点下方胶囊展开待办 · 右键打开 KuroCat 设置'
            : '按住拖动 · 打字时猫猫实时同步敲键盘 · 右键打开设置'
        }
        className={`relative overflow-visible ${
          orbitMode
            ? 'cursor-grab active:cursor-grabbing'
            : isFloatingDragging
            ? 'cursor-grabbing'
            : 'cursor-grab'
        }`}
      >
        {/* 2D 官方 Canvas 引擎 */}
        <canvas
          ref={canvas2dRef}
          style={{
            display: show3dCanvas ? 'none' : 'block',
            width: '100%',
            height: '100%',
          }}
          className="block w-full h-full"
        />

        {/* 3D 官方 Three.js 引擎（独立包装层，换猫时自动向右展开宽舞台播放「偷袭尾巴→炸毛弹飞→换班占座」全过程） */}
        <div
          ref={canvas3dWrapRef}
          style={{
            left: '0px',
            top: '0px',
            width: '100%',
            height: '100%',
          }}
          className="absolute pointer-events-none"
        >
          <canvas
            ref={canvas3dRef}
            style={{
              display: show3dCanvas ? 'block' : 'none',
              width: '100%',
              height: '100%',
            }}
            className="block w-full h-full"
          />
        </div>
      </div>

      {/* 收起浮标模式下的极简状态操作胶囊：一键展开待办 + 一键直达 KuroCat 设置 */}
      {isBuoy && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`-mt-2.5 z-30 inline-flex items-center rounded-full border backdrop-blur-xl transition-all duration-150 ${
            isDarkGlass
              ? 'bg-[#222631]/92 border-white/14 text-stone-100 shadow-[0_8px_24px_rgba(0,0,0,0.42)]'
              : 'bg-white/92 border-stone-200/90 text-stone-800 shadow-[0_8px_22px_rgba(15,23,42,0.14)]'
          }`}
        >
          <button
            type="button"
            onClick={() => onExpandBuoy?.()}
            title="点击展开待办面板"
            className={`inline-flex items-center gap-1.5 pl-3 pr-2.5 py-1 rounded-l-full text-[11.5px] font-semibold transition-colors cursor-pointer ${
              isDarkGlass ? 'hover:bg-white/10' : 'hover:bg-stone-100/90'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isFocusRunning
                  ? 'bg-rose-400 animate-pulse'
                  : uncompletedCount === 0
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
            />
            <span className="tabular-nums">
              {uncompletedCount === 0 ? '0 Done' : `${uncompletedCount} 待办`}
            </span>
            {focusClockText && (
              <span
                className={`text-[10.5px] font-mono px-1.5 py-0.2 rounded-full ${
                  isDarkGlass
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {focusClockText}
              </span>
            )}
            {effectivePrivacy && (
              <EyeOff className="w-3 h-3 text-teal-400 shrink-0" />
            )}
            <ChevronUp className="w-3.5 h-3.5 opacity-60" />
          </button>

          <div
            className={`w-px h-3.5 ${
              isDarkGlass ? 'bg-white/12' : 'bg-stone-200'
            }`}
          />

          <button
            type="button"
            onClick={() => toggleSettings()}
            title="打开 KuroCat 设置（换猫 / 键盘 / 耳机 / 项圈 / 猫条）"
            className={`inline-flex items-center justify-center px-2.5 py-1 rounded-r-full transition-colors cursor-pointer ${
              isSettingsOpen
                ? isDarkGlass
                  ? 'bg-amber-500/22 text-amber-300'
                  : 'bg-amber-50 text-amber-700'
                : isDarkGlass
                ? 'hover:bg-white/10 text-stone-300'
                : 'hover:bg-stone-100/90 text-stone-600'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 紧凑版 KuroCat 控制台（固定视口边界防裁剪 + 核心控件前置 + 零食表情折叠） */}
      {isSettingsOpen && (
        <div
          onMouseEnter={openControls}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${popoverCoords.left}px`,
            top: `${popoverCoords.top}px`,
            maxHeight: `${popoverCoords.maxHeight}px`,
          }}
          className={`fixed z-[80] w-[296px] overflow-y-auto rounded-2xl border p-3 backdrop-blur-2xl ${surfaceCls}`}
        >
          {/* 标题栏 */}
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[12px] font-bold tracking-tight">
                KuroCat 控制台
              </span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                  isDarkGlass
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {effectiveRenderMode.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {effectiveRenderMode === '3d' && (
                <button
                  type="button"
                  onClick={() => engine3dRef.current?.resetOrbit()}
                  title="重置 3D 视角"
                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                    isDarkGlass ? 'hover:bg-white/10 text-stone-300' : 'hover:bg-stone-100 text-stone-500'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                aria-label="关闭控制台"
                className={`p-1 rounded-lg transition-colors cursor-pointer ${
                  isDarkGlass ? 'hover:bg-white/10 text-stone-300' : 'hover:bg-stone-100 text-stone-500'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 1. 3D / 2D 切换 + 呼噜音效开关 */}
          <div className="grid grid-cols-3 gap-1.5 mb-2.5">
            {(['3d', '2d'] as const).map((rm) => {
              const active = effectiveRenderMode === rm;
              const disabled = rm === '3d' && (skin.id === 'dafeiyu' || webglFailed);
              return (
                <button
                  key={rm}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChangePrefs((prev) => ({ ...prev, renderMode: rm }))
                  }
                  className={`py-1.5 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer disabled:opacity-40 ${
                    active
                      ? isDarkGlass
                        ? 'bg-emerald-500/22 border-emerald-400/50 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : isDarkGlass
                      ? 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                      : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {rm === '3d' ? '3D 模式' : '2D 模式'}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChangePrefs((prev) => ({
                  ...prev,
                  audioEnabled: !prev.audioEnabled,
                }))
              }
              className={`py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${
                prefs.audioEnabled
                  ? isDarkGlass
                    ? 'bg-amber-500/22 border-amber-400/50 text-amber-200'
                    : 'bg-amber-50 border-amber-500 text-amber-800'
                  : isDarkGlass
                  ? 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                  : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {prefs.audioEnabled ? (
                <Volume2 className="w-3 h-3" />
              ) : (
                <VolumeX className="w-3 h-3" />
              )}
              <span>{prefs.audioEnabled ? '呼噜开' : '静音'}</span>
            </button>
          </div>

          {/* 2. 猫咪皮肤 */}
          <div className="mb-2.5">
            <div className="text-[10.5px] font-medium opacity-70 mb-1">
              猫咪角色
            </div>
            <div className="grid grid-cols-4 gap-1">
              {BUILTIN_WEB_CATS.map((cat) => {
                const active = prefs.skinId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      onChangePrefs((prev) => ({ ...prev, skinId: cat.id }))
                    }
                    className={`flex flex-col items-center gap-0.5 py-1 px-1 rounded-xl border text-[10px] font-medium transition-all cursor-pointer ${
                      active
                        ? isDarkGlass
                          ? 'bg-amber-500/22 border-amber-400/60 text-amber-200'
                          : 'bg-amber-50 border-amber-500 text-amber-900'
                        : isDarkGlass
                        ? 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                        : 'bg-stone-50 border-stone-200/80 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="text-[13px] leading-none">{cat.emoji}</span>
                    <span className="truncate max-w-full">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 键盘配列 & 朝向 / 配色 */}
          <div className="mb-2.5">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10.5px] font-medium opacity-70 inline-flex items-center gap-1">
                <Keyboard className="w-3 h-3" />
                键盘配列
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangePrefs((prev) => ({
                      ...prev,
                      keyboardOrientation:
                        prev.keyboardOrientation === 'cat' ? 'viewer' : 'cat',
                    }))
                  }
                  className={`text-[10px] px-1.5 py-0.5 rounded-md border transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'bg-white/6 border-white/12 text-stone-200 hover:bg-white/12'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {prefs.keyboardOrientation === 'viewer' ? '正向' : '反向'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangePrefs((prev) => ({
                      ...prev,
                      whiteKeyboard: !prev.whiteKeyboard,
                    }))
                  }
                  className={`text-[10px] px-1.5 py-0.5 rounded-md border transition-colors cursor-pointer ${
                    prefs.whiteKeyboard
                      ? isDarkGlass
                        ? 'bg-white text-stone-900 border-white'
                        : 'bg-stone-900 text-white border-stone-900'
                      : isDarkGlass
                      ? 'bg-white/6 border-white/12 text-stone-200 hover:bg-white/12'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {prefs.whiteKeyboard ? '浅键帽' : '深键帽'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {KEYBOARD_LAYOUT_OPTIONS.map((opt) => {
                const active = prefs.keyboardLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangePrefs((prev) => ({
                        ...prev,
                        keyboardLayout: opt.id,
                      }))
                    }
                    className={`py-1 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? isDarkGlass
                          ? 'bg-sky-500/22 border-sky-400/50 text-sky-200'
                          : 'bg-sky-50 border-sky-500 text-sky-800'
                        : isDarkGlass
                        ? 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. 体型缩放滑块 */}
          <div className="mb-2.5">
            <div className="flex items-center justify-between text-[10.5px] opacity-75 mb-1">
              <span>桌宠尺寸</span>
              <span className="tabular-nums font-semibold">
                {Math.round(prefs.scale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={65}
              max={135}
              step={5}
              value={Math.round(prefs.scale * 100)}
              onChange={(e) =>
                onChangePrefs((prev) => ({
                  ...prev,
                  scale: Number(e.target.value) / 100,
                }))
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* 5. 折叠区：配饰、喂猫条与互动表情 */}
          <div
            className={`pt-2 border-t ${
              isDarkGlass ? 'border-white/10' : 'border-stone-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsExtrasOpen((v) => !v)}
              className={`w-full flex items-center justify-between py-1 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                isDarkGlass
                  ? 'text-stone-300 hover:bg-white/8'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Fish className="w-3 h-3" />
                配饰、零食与互动表情
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isExtrasOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isExtrasOpen && (
              <div className="mt-2 space-y-2.5">
                {/* 耳机 & 按键气泡 & 项圈 */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangePrefs((prev) => ({
                        ...prev,
                        headphones: !prev.headphones,
                      }))
                    }
                    className={`py-1 px-2 rounded-lg border text-[10.5px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      prefs.headphones
                        ? isDarkGlass
                          ? 'bg-violet-500/22 border-violet-400/50 text-violet-200'
                          : 'bg-violet-50 border-violet-500 text-violet-800'
                        : isDarkGlass
                        ? 'bg-white/5 border-white/10 text-stone-300'
                        : 'bg-stone-50 border-stone-200 text-stone-600'
                    }`}
                  >
                    <Headphones className="w-3 h-3" />
                    耳机
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangePrefs((prev) => ({
                        ...prev,
                        showKeyBubbles: !prev.showKeyBubbles,
                      }))
                    }
                    className={`py-1 px-2 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer ${
                      prefs.showKeyBubbles
                        ? isDarkGlass
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                        : isDarkGlass
                        ? 'bg-white/5 border-white/10 text-stone-300'
                        : 'bg-stone-50 border-stone-200 text-stone-600'
                    }`}
                  >
                    按键气泡
                  </button>
                </div>

                {effectiveRenderMode === '3d' && (
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10.5px] opacity-70">3D 项圈</span>
                    <div className="flex items-center gap-1">
                      {COLLAR_OPTIONS.map((c) => {
                        const active = prefs.collar === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              onChangePrefs((prev) => ({ ...prev, collar: c.id }))
                            }
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] border transition-colors cursor-pointer ${
                              active
                                ? isDarkGlass
                                  ? 'bg-amber-500/22 border-amber-400/60 text-amber-200'
                                  : 'bg-amber-50 border-amber-500 text-amber-900'
                                : isDarkGlass
                                ? 'bg-white/5 border-white/10 text-stone-300'
                                : 'bg-stone-50 border-stone-200 text-stone-600'
                            }`}
                          >
                            {c.id !== 'none' && (
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: c.dot }}
                              />
                            )}
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 喂猫条 */}
                <div className="grid grid-cols-4 gap-1">
                  {TREAT_FLAVOR_LIST.map((t) => {
                    const active = activeTreat === t.id;
                    const labelMap: Record<TreatFlavor, string> = {
                      tuna: '金枪鱼',
                      chicken: '鸡肉',
                      salmon: '三文鱼',
                      bonito: '木鱼花',
                    };
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTreat(t.id)}
                        className={`py-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? isDarkGlass
                              ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                              : 'bg-rose-50 border-rose-500 text-rose-800'
                            : isDarkGlass
                            ? 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                            : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        {labelMap[t.id]}
                      </button>
                    );
                  })}
                </div>

                {/* 互动表情 */}
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['happy', '开心蹭蹭'],
                      ['curious', '歪头好奇'],
                      ['boop', '点鼻子'],
                      ['tailPoke', '戳尾炸毛'],
                      ['cross', '生气气'],
                      ['sleep', '打盹睡觉'],
                    ] as const
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => triggerEmotion(kind)}
                      className={`py-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'bg-white/5 border-white/10 text-stone-200 hover:bg-white/12'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
