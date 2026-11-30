// DEV 2: beep for OK, buzz for errors, plus a coloured flash (see <FlashOverlay>).
import { useCallback, useRef, useState } from 'react';

export type FeedbackKind = 'ok' | 'error';

const SOUND_KEY = 'carton-scanner-sound';
let audio: AudioContext | null = null;

export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

function getCtx(): AudioContext | null {
  if (!audio) {
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    audio = new C();
  }
  if (audio.state === 'suspended') void audio.resume();
  return audio;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number) {
  const a = getCtx();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  const t0 = a.currentTime + start;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function playTone(kind: FeedbackKind) {
  if (!isSoundOn()) return;
  try {
    if (kind === 'ok') {
      tone(880, 0, 0.12, 'sine', 0.25);
    } else {
      tone(160, 0, 0.18, 'sawtooth', 0.3);
      tone(130, 0.2, 0.25, 'sawtooth', 0.3);
    }
  } catch {
    /* audio is a bonus, never break scanning */
  }
}

export function useScanFeedback() {
  const [flash, setFlash] = useState<{ id: number; kind: FeedbackKind } | null>(null);
  const [soundOn, setSoundState] = useState<boolean>(isSoundOn);
  const counter = useRef(0);

  const signal = useCallback((kind: FeedbackKind) => {
    playTone(kind);
    counter.current += 1;
    setFlash({ id: counter.current, kind });
  }, []);

  const setSoundOn = useCallback((on: boolean) => {
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    setSoundState(on);
  }, []);

  return { flash, signal, soundOn, setSoundOn };
}
