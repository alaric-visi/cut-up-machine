import type { CutSettings } from './cut-up';
import { isCutMode } from './fragments';
import { SEED_MAX } from './random';
import { isShape, type Shape } from './shape';
import { isSource, MAX_SOURCES, type Source } from './sources';

/**
 * Share links: a cut's recipe in the URL's hash, so it never reaches a server. The recipe is
 * the method, its settings and the seed, and (if the sender chooses) the texts themselves:
 * with the texts, the link reproduces the cut exactly; without, it hands over a way of cutting.
 */
export interface SharedCut {
  settings: CutSettings;
  sources?: Source[];
}

export const SHARE_PREFIX = '#cut=';
/** Links longer than this are unreliable in some mail and chat apps. */
export const MAX_LINK_LENGTH = 8000;

/** The compact form that goes in the link. */
interface Wire {
  v: 1;
  m: string;
  c: number;
  s: number;
  p?: 1;
  h?: Shape;
  t?: [string, number][];
}

function toWire({ settings, sources }: SharedCut): Wire {
  const wire: Wire = { v: 1, m: settings.mode, c: settings.chaos, s: settings.seed };
  if (settings.punctuation === 'strip') wire.p = 1;
  if (settings.shape) wire.h = settings.shape;
  if (sources) wire.t = sources.map((s) => [s.text, s.weight]);
  return wire;
}

/** Checks everything a link carries: it came from outside, so nothing is trusted. */
export function fromWire(value: unknown): SharedCut | null {
  if (typeof value !== 'object' || value === null) return null;
  const w = value as Record<string, unknown>;
  if (w.v !== 1 || !isCutMode(w.m)) return null;
  if (typeof w.c !== 'number' || !(w.c >= 0 && w.c <= 100)) return null;
  if (!Number.isInteger(w.s) || (w.s as number) < 0 || (w.s as number) >= SEED_MAX) return null;
  if (w.h !== undefined && !isShape(w.h)) return null;
  const settings: CutSettings = { mode: w.m, chaos: Math.round(w.c), seed: w.s as number, punctuation: w.p === 1 ? 'strip' : 'keep' };
  if (w.h) settings.shape = w.h as Shape;
  if (w.t === undefined) return { settings };
  if (!Array.isArray(w.t) || w.t.length < 1 || w.t.length > MAX_SOURCES) return null;
  const sources = w.t.map((pair) => (Array.isArray(pair) ? { text: pair[0], weight: pair[1] } : null));
  if (!sources.every(isSource)) return null;
  return { settings, sources: sources as Source[] };
}

// ── Bytes ─────────────────────────────────────────────────────────────────────

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(text: string): Uint8Array | null {
  if (!/^[\w-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/**
 * The hash for a shared cut: `#cut=z…` (deflated JSON) where the browser can compress, or
 * `#cut=j…` (plain JSON) where it can't. Both are base64url, so the link survives being pasted.
 */
export async function encodeShare(shared: SharedCut): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toWire(shared)));
  if (canCompress()) {
    try {
      return `${SHARE_PREFIX}z${bytesToBase64Url(await pipe(json, new CompressionStream('deflate-raw')))}`;
    } catch {
      // Fall through to plain JSON.
    }
  }
  return `${SHARE_PREFIX}j${bytesToBase64Url(json)}`;
}

/** Reads a hash back into a shared cut, or null if it isn't one (or is damaged). */
export async function decodeShare(hash: string): Promise<SharedCut | null> {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  const body = hash.slice(SHARE_PREFIX.length);
  let bytes = base64UrlToBytes(body.slice(1));
  if (!bytes) return null;
  try {
    if (body[0] === 'z') {
      if (!canCompress()) return null;
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    } else if (body[0] !== 'j') {
      return null;
    }
    return fromWire(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export const isShareHash = (hash: string) => hash.startsWith(SHARE_PREFIX);
