/**
 * Read aloud: the result spoken line by line, the line being read highlighted. Chaos unsettles
 * the voice a little, line to line: rate and pitch wander further the higher it is, the same
 * way every time for the same seed. Loaded when first used.
 */
import type { HistoryEntry } from '../app/history';
import { linesOf } from '../core/arrangement';
import { CHAOS_MODES } from '../core/fragments';
import { createSeededRng } from '../core/random';

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Rate and pitch for each line: 1 at chaos 0, wandering up to ±45% (rate) and ±60% (pitch) at 100. */
export function voiceFor(lines: number, seed: number, chaos: number): { rate: number; pitch: number }[] {
  const rng = createSeededRng(seed ^ 0x5eed);
  const p = chaos / 100;
  return Array.from({ length: lines }, () => ({
    rate: clamp(1 + (rng() * 2 - 1) * 0.45 * p, 0.5, 2),
    pitch: clamp(1 + (rng() * 2 - 1) * 0.6 * p, 0.1, 2),
  }));
}

/**
 * Starts reading. Returns a function that stops. `onDone` runs when reading ends, either way.
 */
export function speak(entry: HistoryEntry, box: HTMLElement, onDone: () => void): () => void {
  const a = entry.arrangement;
  const erased = new Set(a.erased ?? []);
  const lines = linesOf(a);
  const chaos = CHAOS_MODES.includes(entry.settings.mode) ? entry.settings.chaos : 50;
  const voice = voiceFor(lines.length, entry.settings.seed, chaos);
  const synth = window.speechSynthesis;
  let stopped = false;
  let position = 0;
  const starts = lines.map((line) => {
    const start = position;
    position += line.length;
    return start;
  });

  const highlight = (index: number | null) => {
    box.querySelectorAll('.speaking').forEach((el) => el.classList.remove('speaking'));
    if (index === null) return;
    for (let k = 0; k < lines[index].length; k++) {
      box.querySelector(`.frag[data-pos="${starts[index] + k}"]`)?.classList.add('speaking');
    }
  };

  const finish = () => {
    if (stopped) return;
    stopped = true;
    highlight(null);
    onDone();
  };

  const say = (index: number) => {
    if (stopped) return;
    if (index >= lines.length) return finish();
    const text = lines[index]
      .filter((f) => !erased.has(f))
      .map((f) => a.fragments[f])
      .join(' ');
    if (!text.trim()) return say(index + 1);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || 'en-GB';
    utterance.rate = voice[index].rate;
    utterance.pitch = voice[index].pitch;
    utterance.onstart = () => highlight(index);
    utterance.onend = () => say(index + 1);
    utterance.onerror = () => finish();
    synth.speak(utterance);
  };

  synth.cancel();
  say(0);
  return () => {
    if (stopped) return;
    synth.cancel();
    finish();
  };
}
