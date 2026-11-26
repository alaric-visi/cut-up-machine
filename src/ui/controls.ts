import { formatSeed, parseSeed } from '../core/random';

export function initChaosSlider(slider: HTMLInputElement, onChange: (chaos: number) => void): void {
  slider.addEventListener('input', () => onChange(Number(slider.value)));
}

export function renderChaos(slider: HTMLInputElement, readout: HTMLOutputElement, chaos: number): void {
  slider.value = String(chaos);
  readout.textContent = String(chaos);
}

export type SeedInput = { kind: 'random' } | { kind: 'fixed'; seed: number } | { kind: 'invalid' };

/** Reads the seed box: empty means a random seed each cut. */
export function readSeedInput(text: string): SeedInput {
  if (!text.trim()) return { kind: 'random' };
  const seed = parseSeed(text);
  return seed === null ? { kind: 'invalid' } : { kind: 'fixed', seed };
}

/** Shows the fixed seed in the box, unless someone is typing in it. */
export function renderSeed(input: HTMLInputElement, fixedSeed: number | null): void {
  if (document.activeElement === input) return;
  input.value = fixedSeed === null ? '' : formatSeed(fixedSeed);
}
