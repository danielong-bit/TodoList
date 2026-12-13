// QuietDesk tactile UI sound engine using Web Audio API
// Engineered with low-gain, warm-filtered sine and triangle tones to remain peaceful, calm, and non-intrusive.

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Task completion sound:
 * A warm, quiet dual-tone marimba chime (E5 -> G#5) with soft exponential decay.
 */
export function playTaskCompleteSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    // Warm chord: 659.25 Hz (E5) and 830.61 Hz (G#5)
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    osc1.frequency.exponentialRampToValueAtTime(830.61, now + 0.08);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(830.61, now + 0.04);
    osc2.frequency.exponentialRampToValueAtTime(1046.5, now + 0.16);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.045, now + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.04);
    osc1.stop(now + 0.35);
    osc2.stop(now + 0.35);
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Task added sound:
 * A subtle, tactile paper-like tick tap (gentle 780Hz -> 380Hz micro-drop).
 */
export function playTaskAddSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.035);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.032, now + 0.006);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Focus timer started / paused:
 * Peaceful meditation bell tone (432Hz fundamental with soft resonance).
 */
export function playFocusTimerSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const oscSub = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(432, now); // Concert 432 Hz calming tone

    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(864, now);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.048, now + 0.03);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

    osc.connect(filter);
    oscSub.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    oscSub.start(now);
    osc.stop(now + 0.75);
    oscSub.stop(now + 0.75);
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Focus session complete sound:
 * Gentle triad chime celebrating 25 minutes of deep focus.
 */
export function playFocusFinishSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const startTime = now + idx * 0.12;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gainNode.gain.setValueAtTime(0.001, startTime);
      gainNode.gain.linearRampToValueAtTime(0.04, startTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.5);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.55);
    });
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Subtle toggle micro-click for settings/switches.
 */
export function playToggleSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1020, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.02);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.022, now + 0.004);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.035);
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Crisp wooden tick when checking off an inline subtask step.
 */
export function playSubtaskCheckSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.055); // A5
    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.03, now + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch {
    // Ignore audio errors gracefully
  }
}

/**
 * Airy harmonic whoosh-pop for opening the Command Palette (Ctrl+K).
 */
export function playCommandOpenSound(enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392, now); // G4
    osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.065); // D5
    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.026, now + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {
    // Ignore audio errors gracefully
  }
}

/* ============================================================================
 * HTML5 Audio 专注环境音引擎 (雨声 Rain / 白噪音 White Noise / 咖啡馆 Cafe)
 * 使用标准 HTMLAudioElement (new Audio()) 播放高保真无缝循环 WAV 音频源
 * ============================================================================ */

import { AmbientSoundType } from './types';

type ActiveAmbientType = Exclude<AmbientSoundType, 'off'>;

interface AmbientChannel {
  type: ActiveAmbientType;
  audio: HTMLAudioElement;
  gain: number;
  targetGain: number;
  fadeStartGain: number;
  fadeStartTime: number;
  fadeDurationMs: number;
}

const CROSSFADE_DURATION_MS = 650;
const FADEOUT_STOP_DURATION_MS = 420;

const ambientChannels = new Map<ActiveAmbientType, AmbientChannel>();
const cachedAmbientBlobUrls: Partial<Record<ActiveAmbientType, string>> = {};
let ambientMasterVolume = 0.55;
let ambientFadeRafId: number | null = null;

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * 生成无缝循环（首尾平滑交叉淡化）的双声道 16-bit PCM WAV Blob URL
 * 供 HTML5 <audio> / new Audio() 原生播放与音量控制
 */
function getOrCreateAmbientWavUrl(type: ActiveAmbientType): string {
  if (cachedAmbientBlobUrls[type]) {
    return cachedAmbientBlobUrls[type]!;
  }

  const sampleRate = 22050;
  const durationSec = 6; // 6秒主循环 + 0.4秒首尾无缝交叉淡化
  const crossfadeSamples = Math.floor(sampleRate * 0.4);
  const totalGenerated = sampleRate * durationSec + crossfadeSamples;
  const finalSamples = sampleRate * durationSec;

  const leftRaw = new Float32Array(totalGenerated);
  const rightRaw = new Float32Array(totalGenerated);

  // 状态滤波变量
  let b0L = 0, b1L = 0, b2L = 0;
  let b0R = 0, b1R = 0, b2R = 0;
  let lpL = 0, lpR = 0;

  // 预生成稀疏水滴或咖啡馆木质微响脉冲
  const droplets: Array<{ pos: number; freq: number; pan: number; amp: number; decay: number }> = [];
  if (type === 'rain') {
    const dropCount = 85;
    for (let d = 0; d < dropCount; d++) {
      droplets.push({
        pos: Math.floor(Math.random() * (totalGenerated - 1200)),
        freq: 900 + Math.random() * 1400,
        pan: 0.25 + Math.random() * 0.5,
        amp: 0.04 + Math.random() * 0.06,
        decay: 0.0035 + Math.random() * 0.004,
      });
    }
  } else if (type === 'forest') {
    // 林间溪流：清脆溪水涟漪与偶发林鸟清鸣泛音
    const rippleCount = 54;
    for (let r = 0; r < rippleCount; r++) {
      const isBird = r < 5;
      droplets.push({
        pos: Math.floor(Math.random() * (totalGenerated - 2600)),
        freq: isBird ? 1650 + Math.random() * 750 : 620 + Math.random() * 920,
        pan: 0.15 + Math.random() * 0.7,
        amp: isBird ? 0.022 + Math.random() * 0.018 : 0.032 + Math.random() * 0.04,
        decay: isBird ? 0.0011 + Math.random() * 0.0008 : 0.0028 + Math.random() * 0.003,
      });
    }
  } else if (type === 'fireplace') {
    // 壁炉篝火：温暖干燥松木微噼啪声
    const crackleCount = 68;
    for (let f = 0; f < crackleCount; f++) {
      droplets.push({
        pos: Math.floor(Math.random() * (totalGenerated - 900)),
        freq: 420 + Math.random() * 1600,
        pan: 0.28 + Math.random() * 0.44,
        amp: 0.05 + Math.random() * 0.075,
        decay: 0.007 + Math.random() * 0.008,
      });
    }
  } else if (type === 'cafe') {
    // 咖啡馆偶发的柔和杯碟/书页木质微泛音
    const clinkCount = 22;
    for (let c = 0; c < clinkCount; c++) {
      droplets.push({
        pos: Math.floor(Math.random() * (totalGenerated - 2400)),
        freq: 380 + Math.random() * 520,
        pan: 0.2 + Math.random() * 0.6,
        amp: 0.03 + Math.random() * 0.045,
        decay: 0.0018 + Math.random() * 0.002,
      });
    }
  }

  for (let i = 0; i < totalGenerated; i++) {
    const t = i / sampleRate;
    const wL = Math.random() * 2 - 1;
    const wR = Math.random() * 2 - 1;

    // Kellet 粉红噪音近似滤波
    b0L = 0.99765 * b0L + wL * 0.099046;
    b1L = 0.96300 * b1L + wL * 0.2965164;
    b2L = 0.57000 * b2L + wL * 1.0526913;
    const pinkL = (b0L + b1L + b2L + wL * 0.1848) * 0.08;

    b0R = 0.99765 * b0R + wR * 0.099046;
    b1R = 0.96300 * b1R + wR * 0.2965164;
    b2R = 0.57000 * b2R + wR * 1.0526913;
    const pinkR = (b0R + b1R + b2R + wR * 0.1848) * 0.08;

    if (type === 'whitenoise') {
      // 柔和温润白噪（平滑掉刺耳高频）
      lpL = lpL * 0.72 + (pinkL * 0.75 + wL * 0.045) * 0.28;
      lpR = lpR * 0.72 + (pinkR * 0.75 + wR * 0.045) * 0.28;
      const breath = 0.92 + 0.08 * Math.sin((2 * Math.PI * t) / 6);
      leftRaw[i] = lpL * 1.35 * breath;
      rightRaw[i] = lpR * 1.35 * breath;
    } else if (type === 'rain') {
      // 窗外细雨：绵密中低频雨幕 + 微幅阵雨呼吸起伏
      lpL = lpL * 0.84 + (pinkL * 0.9 + wL * 0.06) * 0.16;
      lpR = lpR * 0.84 + (pinkR * 0.9 + wR * 0.06) * 0.16;
      const swell = 0.86 + 0.14 * Math.sin((2 * Math.PI * t) / 3) * Math.cos((2 * Math.PI * t) / 6);
      leftRaw[i] = lpL * 1.65 * swell;
      rightRaw[i] = lpR * 1.65 * swell;
    } else if (type === 'forest') {
      // 林间溪流：温润溪水声底 + 松林微风立体声游移
      lpL = lpL * 0.88 + (pinkL * 0.95 + wL * 0.03) * 0.12;
      lpR = lpR * 0.88 + (pinkR * 0.95 + wR * 0.03) * 0.12;
      const breezeL = 0.82 + 0.18 * Math.sin((2 * Math.PI * t) / 6);
      const breezeR = 0.82 + 0.18 * Math.cos((2 * Math.PI * t) / 6);
      leftRaw[i] = lpL * 1.85 * breezeL;
      rightRaw[i] = lpR * 1.85 * breezeR;
    } else if (type === 'fireplace') {
      // 壁炉篝火：深沉温暖低频炉膛热流 + 摇曳火光调制
      lpL = lpL * 0.965 + pinkL * 0.035;
      lpR = lpR * 0.965 + pinkR * 0.035;
      const hearthFlicker = 0.8 + 0.2 * Math.sin((2 * Math.PI * t) / 2) * Math.sin((2 * Math.PI * t) / 3);
      const warmSub = 0.022 * Math.sin(2 * Math.PI * 65 * t) * hearthFlicker;
      leftRaw[i] = lpL * 3.1 * hearthFlicker + warmSub;
      rightRaw[i] = lpR * 3.1 * hearthFlicker + warmSub;
    } else {
      // 午后咖啡馆：温暖室内漫反射低频底噪 + 柔和人声频段起伏包络
      lpL = lpL * 0.93 + pinkL * 0.07;
      lpR = lpR * 0.93 + pinkR * 0.07;
      const murmurModL =
        0.75 +
        0.25 * Math.sin(2 * Math.PI * 0.5 * t) * Math.sin(2 * Math.PI * 1.333 * t);
      const murmurModR =
        0.75 +
        0.25 * Math.cos(2 * Math.PI * 0.5 * t) * Math.sin(2 * Math.PI * 1.166 * t);
      const roomTone =
        0.018 * Math.sin(2 * Math.PI * 110 * t) +
        0.012 * Math.sin(2 * Math.PI * 164.8 * t);
      leftRaw[i] = lpL * 2.4 * murmurModL + roomTone;
      rightRaw[i] = lpR * 2.4 * murmurModR + roomTone;
    }
  }

  // 叠加细雨微滴或咖啡馆轻微环境泛音
  for (const drop of droplets) {
    const maxLen = 900;
    for (let k = 0; k < maxLen && drop.pos + k < totalGenerated; k++) {
      const env = Math.exp(-k * drop.decay) * Math.sin((Math.PI * Math.min(k, 24)) / 24);
      const sampleVal =
        Math.sin((2 * Math.PI * drop.freq * k) / sampleRate) * drop.amp * env;
      leftRaw[drop.pos + k] += sampleVal * (1 - drop.pan);
      rightRaw[drop.pos + k] += sampleVal * drop.pan;
    }
  }

  // 构建 16-bit 双声道 WAV Buffer 并执行首尾交叉淡化，确保 loop=true 100% 无接缝
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataByteLen = finalSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLen);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLen, true);
  writeAsciiString(view, 8, 'WAVE');
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // 16 bits per sample
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataByteLen, true);

  let offset = 44;
  for (let i = 0; i < finalSamples; i++) {
    let sL = leftRaw[i];
    let sR = rightRaw[i];

    // 首部 crossfadeSamples 与尾部溢出段进行等功率平滑交叉混合
    if (i < crossfadeSamples) {
      const alpha = i / crossfadeSamples;
      const fadeIn = Math.sin(alpha * Math.PI * 0.5);
      const fadeOut = Math.cos(alpha * Math.PI * 0.5);
      sL = sL * fadeIn + leftRaw[finalSamples + i] * fadeOut;
      sR = sR * fadeIn + rightRaw[finalSamples + i] * fadeOut;
    }

    const clampedL = Math.max(-0.95, Math.min(0.95, sL));
    const clampedR = Math.max(-0.95, Math.min(0.95, sR));

    view.setInt16(offset, Math.round(clampedL * 32767), true);
    view.setInt16(offset + 2, Math.round(clampedR * 32767), true);
    offset += 4;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  cachedAmbientBlobUrls[type] = url;
  return url;
}

function getOrCreateAmbientChannel(type: ActiveAmbientType): AmbientChannel | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const existing = ambientChannels.get(type);
  if (existing) {
    const url = getOrCreateAmbientWavUrl(type);
    if (existing.audio.src !== url) {
      existing.audio.src = url;
    }
    return existing;
  }

  const audio = new Audio(getOrCreateAmbientWavUrl(type));
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = 0;

  const channel: AmbientChannel = {
    type,
    audio,
    gain: 0,
    targetGain: 0,
    fadeStartGain: 0,
    fadeStartTime: 0,
    fadeDurationMs: CROSSFADE_DURATION_MS,
  };
  ambientChannels.set(type, channel);
  return channel;
}

function applyChannelVolumes(): void {
  for (const ch of ambientChannels.values()) {
    ch.audio.volume = Math.max(0, Math.min(1, ambientMasterVolume * ch.gain));
  }
}

function stepAmbientFade(now: number): void {
  let hasPendingFade = false;

  for (const ch of ambientChannels.values()) {
    if (ch.gain !== ch.targetGain) {
      const duration = Math.max(1, ch.fadeDurationMs);
      const progress = Math.min(1, Math.max(0, (now - ch.fadeStartTime) / duration));

      if (progress >= 1) {
        ch.gain = ch.targetGain;
      } else {
        // 等功率交叉淡化曲线 (sin / cos)，切换音轨时保持听感响度平稳无骤降
        if (ch.targetGain > ch.fadeStartGain) {
          const eased = Math.sin(progress * Math.PI * 0.5);
          ch.gain = ch.fadeStartGain + (ch.targetGain - ch.fadeStartGain) * eased;
        } else {
          const eased = Math.cos(progress * Math.PI * 0.5);
          ch.gain = ch.targetGain + (ch.fadeStartGain - ch.targetGain) * eased;
        }
        hasPendingFade = true;
      }
    }

    ch.audio.volume = Math.max(0, Math.min(1, ambientMasterVolume * ch.gain));

    if (ch.targetGain === 0 && ch.gain <= 0.001) {
      ch.gain = 0;
      ch.audio.volume = 0;
      if (!ch.audio.paused) {
        ch.audio.pause();
      }
    }
  }

  if (hasPendingFade) {
    ambientFadeRafId = window.requestAnimationFrame(stepAmbientFade);
  } else {
    ambientFadeRafId = null;
  }
}

function ensureAmbientFadeLoop(): void {
  if (typeof window === 'undefined') return;
  if (ambientFadeRafId === null) {
    ambientFadeRafId = window.requestAnimationFrame(stepAmbientFade);
  }
}

/**
 * 同步 HTML5 Audio 环境音播放状态与音量（支持不同类型间等功率平滑 Cross-fade 过渡）
 */
export function syncAmbientAudio(
  soundType: AmbientSoundType,
  volume: number,
  shouldPlay: boolean
): void {
  try {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    const safeVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.55));
    ambientMasterVolume = safeVol;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const isTurningOff = !shouldPlay || soundType === 'off';

    // 1. 若需要开启某种环境音，确保对应通道就绪并平滑淡入
    let targetChannel: AmbientChannel | null = null;
    if (!isTurningOff) {
      targetChannel = getOrCreateAmbientChannel(soundType);
      if (targetChannel) {
        if (targetChannel.targetGain !== 1) {
          targetChannel.fadeStartGain = targetChannel.gain;
          targetChannel.targetGain = 1;
          targetChannel.fadeStartTime = now;
          targetChannel.fadeDurationMs = CROSSFADE_DURATION_MS;
        }
        targetChannel.audio.volume = Math.max(
          0,
          Math.min(1, ambientMasterVolume * targetChannel.gain)
        );
        if (targetChannel.audio.paused) {
          const playPromise = targetChannel.audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              // 忽略浏览器首次未交互自动播放限制，用户点击专注按钮后会自动恢复播放
            });
          }
        }
      }
    }

    // 2. 其他正在播放或淡入中的通道同步平滑淡出（与新通道构成交叉淡化 Cross-fade）
    for (const ch of ambientChannels.values()) {
      if (targetChannel && ch.type === targetChannel.type) continue;
      if (ch.targetGain !== 0 || (!ch.audio.paused && ch.gain > 0)) {
        ch.fadeStartGain = ch.gain;
        ch.targetGain = 0;
        ch.fadeStartTime = now;
        ch.fadeDurationMs = isTurningOff ? FADEOUT_STOP_DURATION_MS : CROSSFADE_DURATION_MS;
      }
    }

    applyChannelVolumes();

    const needsFade = Array.from(ambientChannels.values()).some(
      (ch) => ch.gain !== ch.targetGain
    );
    if (needsFade) {
      ensureAmbientFadeLoop();
    }
  } catch {
    // 忽略音频异常
  }
}

/**
 * 实时调节 HTML5 Audio 环境音音量滑块 (0.0 ~ 1.0)
 */
export function setAmbientAudioVolume(volume: number): void {
  try {
    const safeVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.55));
    ambientMasterVolume = safeVol;
    applyChannelVolumes();
  } catch {
    // ignore
  }
}

