import { describe, expect, it } from 'vitest';
import {
  createSeed,
  createSeededRng,
  formatSeed,
  parseSeed,
  randomBetween,
  randomInt,
  SEED_MAX,
} from '../src/core/random';

describe('createSeededRng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    expect(Array.from({ length: 10 }, a)).toEqual(Array.from({ length: 10 }, b));
  });

  it('gives different sequences for different seeds', () => {
    expect(createSeededRng(1)()).not.toBe(createSeededRng(2)());
  });

  it('stays within [0, 1)', () => {
    const rng = createSeededRng(7);
    for (let i = 0; i < 1000; i++) {
      const n = rng();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});

describe('randomInt / randomBetween', () => {
  it('randomInt stays in [0, max)', () => {
    const rng = createSeededRng(3);
    for (let i = 0; i < 500; i++) {
      const n = randomInt(5, rng);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(5);
    }
  });

  it('randomBetween covers both ends', () => {
    const rng = createSeededRng(9);
    const seen = new Set(Array.from({ length: 500 }, () => randomBetween(4, 8, rng)));
    expect([...seen].sort()).toEqual([4, 5, 6, 7, 8]);
  });
});

describe('seeds', () => {
  it('createSeed stays within 24 bits', () => {
    const rng = createSeededRng(11);
    for (let i = 0; i < 500; i++) {
      const s = createSeed(rng);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(SEED_MAX);
    }
  });

  it('formats as six upper-case hex digits', () => {
    expect(formatSeed(0)).toBe('000000');
    expect(formatSeed(0x4f2a9c)).toBe('4F2A9C');
    expect(formatSeed(SEED_MAX - 1)).toBe('FFFFFF');
  });

  it('parses what formatSeed produces, and friendly variants', () => {
    expect(parseSeed('4F2A9C')).toBe(0x4f2a9c);
    expect(parseSeed(' #4f2a9c ')).toBe(0x4f2a9c);
    expect(parseSeed('a')).toBe(10);
  });

  it('rejects things that are not seeds', () => {
    for (const s of ['', 'xyz', '1234567', '#', '4F 2A']) expect(parseSeed(s)).toBeNull();
  });
});
