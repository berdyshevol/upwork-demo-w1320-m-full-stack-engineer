import { cookies } from 'next/headers';
import type { Overlay } from './content';

/**
 * Visitor-written state (approved copy versions) lives in a cookie — never server memory
 * (see .claude/adr/0001). Each version is a full overlay vs the seed, so rollback is a pop.
 */
const COOKIE = 'vciso-copy';
const MAX_VERSIONS = 6;

export interface Version {
  v: number;
  note: string;
  overlay: Overlay;
}

export interface CopyState {
  versions: Version[]; // newest last; empty = seed (v1)
}

const EMPTY: CopyState = { versions: [] };

export async function readState(): Promise<CopyState> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<CopyState>;
    if (!Array.isArray(parsed.versions)) return EMPTY;
    const versions = parsed.versions.filter(
      (x): x is Version => !!x && typeof x.v === 'number' && Array.isArray(x.overlay),
    );
    return { versions };
  } catch {
    return EMPTY;
  }
}

export function currentOverlay(state: CopyState): Overlay {
  return state.versions.at(-1)?.overlay ?? [];
}

export function currentVersion(state: CopyState): number {
  return state.versions.at(-1)?.v ?? 1;
}

export async function writeState(next: CopyState): Promise<void> {
  let versions = next.versions.slice(-MAX_VERSIONS);
  let encoded = encodeURIComponent(JSON.stringify({ versions }));
  while (encoded.length > 3800 && versions.length > 1) {
    versions = versions.slice(1);
    encoded = encodeURIComponent(JSON.stringify({ versions }));
  }
  (await cookies()).set(COOKIE, encoded, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
  });
}
