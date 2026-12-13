import { BUILTIN_WEB_CATS } from './engine/builtinCats';
import type { CollarColorId } from './engine/catEngine3d';
import type { KeyboardLayoutId } from './engine/keyboardLayout';
import type { KeyboardOrientation, TailKeyMode } from './engine/tailKeyTypes';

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
