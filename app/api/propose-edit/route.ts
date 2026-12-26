import { NextResponse } from 'next/server';
import { applyOverlay } from '@/lib/content';
import { buildPrompt, parsePatch, seededPatch } from '@/lib/patch';
import { readState, currentOverlay } from '@/lib/store';

export const dynamic = 'force-dynamic';

/**
 * Keyless path. Visitors with their own key call their provider from the browser and never hit this.
 * POST {instruction}  -> queues a job on the author's shared endpoint, or returns a labeled seeded patch.
 * GET  ?id=<job>      -> polls that job once; the client bounds total polling to ~3 minutes.
 * DEMO_LLM_URL is read only here. It carries no credential; the gateway adds its own.
 */

function seeded(instruction: string, content: ReturnType<typeof applyOverlay>, notice: string) {
  return NextResponse.json({ mode: 'seeded', patch: seededPatch(instruction, content), notice });
}

export async function POST(req: Request) {
  let instruction = '';
  try {
    const body = (await req.json()) as { instruction?: unknown };
    instruction = typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 400) : '';
  } catch {
    /* fall through */
  }
  if (!instruction) return NextResponse.json({ error: 'Type an instruction first.' }, { status: 400 });

  const content = applyOverlay(currentOverlay(await readState()));
  const base = process.env.DEMO_LLM_URL;
  if (!base) return seeded(instruction, content, 'fallback-off');

  const { system, prompt } = buildPrompt(instruction, content);
  try {
    const created = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: `${system}\n\n${prompt}`, profile: 'simple' }),
      signal: AbortSignal.timeout(15_000),
    });
    if (created.status === 429) return seeded(instruction, content, 'rate-limited');
    if (!created.ok) return seeded(instruction, content, `shared-error:${created.status}`);
    const { id } = (await created.json()) as { id?: unknown };
    if (typeof id !== 'number' && typeof id !== 'string') return seeded(instruction, content, 'shared-error:no-id');
    return NextResponse.json({ mode: 'queued', jobId: String(id) });
  } catch {
    return seeded(instruction, content, 'shared-error:unreachable');
  }
}

export async function GET(req: Request) {
  const base = process.env.DEMO_LLM_URL;
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!base) return NextResponse.json({ status: 'failed', error: 'Shared AI is not configured.' });
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ status: 'failed', error: 'Bad job id.' }, { status: 400 });
  try {
    const res = await fetch(`${base}/${encodeURIComponent(id)}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (res.status === 429) return NextResponse.json({ status: 'running' });
    const job = (await res.json()) as { status?: string; response?: unknown; error?: unknown };
    if (job.status === 'running' || job.status === 'queued' || job.status === 'pending') {
      return NextResponse.json({ status: 'running' });
    }
    if (job.status === 'done' && typeof job.response === 'string') {
      try {
        return NextResponse.json({ status: 'done', mode: 'shared', patch: parsePatch(job.response) });
      } catch (e) {
        return NextResponse.json({ status: 'failed', error: (e as Error).message });
      }
    }
    return NextResponse.json({ status: 'failed', error: typeof job.error === 'string' ? job.error : 'Shared AI job failed.' });
  } catch {
    return NextResponse.json({ status: 'failed', error: 'Shared AI endpoint unreachable.' });
  }
}
