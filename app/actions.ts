'use server';
import { revalidatePath } from 'next/cache';
import { applyOverlay, mergeOverlay } from '@/lib/content';
import { evaluateChanges } from '@/lib/guardrail';
import { readState, writeState, currentOverlay, currentVersion } from '@/lib/store';

export interface ApplyResult {
  ok: boolean;
  version?: number;
  applied?: number;
  blocked?: number;
  error?: string;
}

/** Approve: the guardrail runs again here, server-side, against the visitor's current copy. */
export async function approvePatch(changes: unknown, note: string): Promise<ApplyResult> {
  const state = await readState();
  const overlay = currentOverlay(state);
  const { allowed, blocked } = evaluateChanges(changes, applyOverlay(overlay));
  if (allowed.length === 0) return { ok: false, blocked: blocked.length, error: 'Nothing left to apply after the guardrail.' };
  const v = currentVersion(state) + 1;
  await writeState({
    versions: [
      ...state.versions,
      { v, note: String(note).slice(0, 90), overlay: mergeOverlay(overlay, allowed.map(({ path, value }) => ({ path, value }))) },
    ],
  });
  revalidatePath('/');
  revalidatePath('/control-plane');
  return { ok: true, version: v, applied: allowed.length, blocked: blocked.length };
}

export async function rollback(): Promise<ApplyResult> {
  const state = await readState();
  if (state.versions.length === 0) return { ok: false, error: 'Already at the seeded baseline.' };
  const versions = state.versions.slice(0, -1);
  await writeState({ versions });
  revalidatePath('/');
  revalidatePath('/control-plane');
  return { ok: true, version: versions.at(-1)?.v ?? 1 };
}

export async function resetToSeed(): Promise<ApplyResult> {
  await writeState({ versions: [] });
  revalidatePath('/');
  revalidatePath('/control-plane');
  return { ok: true, version: 1 };
}
