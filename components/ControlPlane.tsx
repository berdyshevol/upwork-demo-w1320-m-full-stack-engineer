'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { usd, type ContentModel } from '@/lib/content';
import { describePath, evaluateChanges, mentionsPricing, type Evaluation } from '@/lib/guardrail';
import { seededPatch, type PatchSource, type RawPatch } from '@/lib/patch';
import { BYOK_HINT, loadByok, PROVIDERS, type Byok } from '@/lib/byok';
import { approvePatch, resetToSeed, rollback } from '@/app/actions';
import { Badge, Button, Card } from '@/components/ui';

interface Proposal {
  source: PatchSource;
  summary: string;
  raw: RawPatch['changes'];
  evaluation: Evaluation;
  notice?: string;
}

const SHARED_WAIT = "Answering on the author's shared key, this takes a while. Add your own key in Settings for instant replies.";
const POLL_LIMIT_MS = 3 * 60 * 1000;

const EXAMPLES = [
  'Make the Starter tagline punchier and call it Foundations',
  'Rename the Growth tier to Scale and shorten its tagline',
  'Cut the Scale price to $2,000',
];

const SOURCE_LABEL: Record<PatchSource, { text: string; tone: 'green' | 'amber' | 'indigo' | 'slate' }> = {
  byok: { text: 'AI-generated · your key', tone: 'green' },
  shared: { text: "AI-generated · author's shared key", tone: 'indigo' },
  mock: { text: 'Mock model (test provider)', tone: 'slate' },
  seeded: { text: 'Seeded patch — canned, not AI-generated', tone: 'amber' },
};

function noticeText(n?: string): string | undefined {
  if (!n) return undefined;
  if (n === 'fallback-off') return 'No AI key is configured and the shared AI is unavailable, so this is a seeded demo patch.';
  if (n === 'rate-limited') return 'The shared AI is rate-limited right now — retry in a minute. Showing a seeded patch meanwhile.';
  if (n.startsWith('shared-error')) return 'The shared AI could not be reached. Showing a seeded patch instead.';
  return n;
}

export default function ControlPlane({ content, version, history }: { content: ContentModel; version: number; history: Array<{ v: number; note: string }> }) {
  const [byok, setByok] = useState<Byok | null>(null);
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState<'idle' | 'thinking' | 'queued'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cancelled = useRef(false);

  useEffect(() => {
    setByok(loadByok());
    return () => {
      cancelled.current = true;
    };
  }, []);

  function finish(source: PatchSource, patch: RawPatch, instr: string, notice?: string) {
    const evaluation = evaluateChanges(patch.changes, content);
    if (evaluation.allowed.length === 0 && evaluation.blocked.length === 0 && mentionsPricing(instr)) {
      evaluation.blocked.push({ path: 'pricing', value: instr, reason: 'Pricing is authoritative and cannot be changed through the copy control plane.' });
    }
    setProposal({ source, summary: patch.summary, raw: patch.changes, evaluation, notice });
    setBusy('idle');
  }

  async function pollShared(jobId: string, instr: string) {
    const started = Date.now();
    setBusy('queued');
    while (!cancelled.current) {
      await new Promise((r) => setTimeout(r, 2000));
      setElapsed(Math.round((Date.now() - started) / 1000));
      if (Date.now() - started > POLL_LIMIT_MS) {
        return finish('seeded', seededPatch(instr, content), instr, 'The shared AI took longer than 3 minutes, so it was abandoned. Showing a seeded patch — add your own key in Settings for instant replies.');
      }
      try {
        const res = await fetch(`/api/propose-edit?id=${encodeURIComponent(jobId)}`, { cache: 'no-store' });
        const job = await res.json();
        if (job.status === 'running') continue;
        if (job.status === 'done' && job.patch) return finish('shared', job.patch, instr);
        return finish('seeded', seededPatch(instr, content), instr, `Shared AI failed (${job.error ?? 'unknown error'}). Showing a seeded patch instead.`);
      } catch {
        /* transient network error: keep polling until the bound */
      }
    }
  }

  async function propose(e?: React.FormEvent) {
    e?.preventDefault();
    const instr = instruction.trim();
    if (!instr) return setError('Type a plain-English copy change first.');
    setError(null);
    setFlash(null);
    setProposal(null);
    setElapsed(0);
    setBusy('thinking');
    const cfg = loadByok();
    setByok(cfg);
    if (cfg) {
      try {
        const { proposeWithByok } = await import('@/lib/llm');
        const patch = await proposeWithByok(cfg, instr, content);
        return finish(cfg.provider === 'mock' ? 'mock' : 'byok', patch, instr);
      } catch (err) {
        return finish('seeded', seededPatch(instr, content), instr, `Your ${cfg.provider} call failed (${(err as Error).message.slice(0, 120)}). Showing a seeded patch instead.`);
      }
    }
    try {
      const res = await fetch('/api/propose-edit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ instruction: instr }),
      });
      const data = await res.json();
      if (data.mode === 'queued') return pollShared(data.jobId, instr);
      if (data.mode === 'seeded') return finish('seeded', data.patch, instr, data.notice);
      throw new Error(data.error ?? 'Unexpected response');
    } catch (err) {
      finish('seeded', seededPatch(instr, content), instr, `Request failed (${(err as Error).message}). Showing a seeded patch instead.`);
    }
  }

  function approve() {
    if (!proposal) return;
    const changes = proposal.evaluation.allowed.map(({ path, value }) => ({ path, value }));
    startTransition(async () => {
      const r = await approvePatch(changes, proposal.summary);
      if (r.ok) {
        setFlash(`Approved — live copy is now v${r.version}. ${r.applied} change${r.applied === 1 ? '' : 's'} applied.`);
        setProposal(null);
        setInstruction('');
      } else setError(r.error ?? 'Could not apply.');
    });
  }

  function doRollback() {
    startTransition(async () => {
      const r = await rollback();
      setFlash(r.ok ? `Rolled back — live copy is now v${r.version}.` : r.error ?? 'Nothing to roll back.');
    });
  }

  function doReset() {
    startTransition(async () => {
      await resetToSeed();
      setFlash('Reset to the seeded baseline (v1).');
    });
  }

  const providerLabel = byok ? PROVIDERS.find((p) => p.id === byok.provider)?.label ?? byok.provider : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge tone="rose">Internal</Badge>
            <Badge data-testid="live-version">Live copy v{version}</Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">AI copy control plane</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Describe a copy change in plain English. The AI returns a structured JSON patch against the content model — never page HTML.
            You review the diff, approve it, and can roll back. Prices and structure are locked by a guardrail.
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          {byok ? (
            <span data-testid="ai-mode">Using your {providerLabel} key · {byok.model}</span>
          ) : (
            <span data-testid="ai-mode">No personal key — keyless fallback</span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-5">
            <form onSubmit={propose} className="space-y-3">
              <label htmlFor="instruction" className="text-sm font-medium">Copy instruction</label>
              <textarea
                id="instruction"
                data-testid="instruction"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                maxLength={400}
                rows={3}
                placeholder="e.g. Rename the Growth tier to Scale and shorten its tagline"
                className="w-full rounded-md border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <div className="flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setInstruction(ex)} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50">
                    {ex}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={busy !== 'idle'} data-testid="propose">
                  {busy === 'idle' ? 'Propose patch' : 'Working…'}
                </Button>
                {error && <span className="text-sm text-rose-600" role="alert">{error}</span>}
              </div>
              {!byok && (
                <p className="text-xs text-slate-500" data-testid="byok-hint">
                  {BYOK_HINT} <Link href="/settings" className="underline">Open Settings</Link>. Without a key, edits run on the author&apos;s shared AI (slow, queued) when available, otherwise a labeled seeded patch.
                </p>
              )}
            </form>
          </Card>

          {busy !== 'idle' && (
            <Card className="p-5" data-testid="progress">
              <div className="flex items-center gap-3 text-sm">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                {busy === 'queued' ? (
                  <span>{SHARED_WAIT} <span className="text-slate-500">({elapsed}s elapsed, gives up at 180s)</span></span>
                ) : (
                  <span>{byok ? `Asking ${providerLabel}…` : 'Requesting a patch…'}</span>
                )}
              </div>
            </Card>
          )}

          {flash && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" data-testid="flash" role="status">
              {flash} <Link href="/" className="font-medium underline">View the live builder</Link>
            </div>
          )}

          {proposal && (
            <Card className="p-5" data-testid="proposal">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Proposed patch</h2>
                <Badge tone={SOURCE_LABEL[proposal.source].tone} data-testid="patch-source">{SOURCE_LABEL[proposal.source].text}</Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">{proposal.summary}</p>
              {noticeText(proposal.notice) && (
                <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800" data-testid="patch-notice">{noticeText(proposal.notice)}</p>
              )}

              {proposal.evaluation.blocked.length > 0 && (
                <div className="mt-4 rounded-md border border-rose-200 bg-rose-50 p-3" role="alert" data-testid="guardrail">
                  <p className="text-sm font-semibold text-rose-800">⛔ Blocked by guardrail</p>
                  <ul className="mt-1 space-y-1 text-sm text-rose-700">
                    {proposal.evaluation.blocked.map((b, i) => (
                      <li key={i}>
                        <code className="rounded bg-rose-100 px-1 text-xs">{b.path}</code>
                        {b.value !== undefined && b.path !== 'pricing' && <> → <code className="text-xs">{JSON.stringify(b.value)}</code></>} — {b.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {proposal.evaluation.allowed.length > 0 ? (
                <div className="mt-4 space-y-3" data-testid="diff">
                  {proposal.evaluation.allowed.map((c) => (
                    <div key={c.path} className="rounded-md border border-slate-200 text-sm">
                      <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
                        {describePath(c.path, content)} <code className="ml-1 text-slate-400">{c.path}</code>
                      </div>
                      <div className="px-3 py-1.5 bg-rose-50 text-rose-800"><span className="mr-2 select-none font-mono">−</span><del data-testid="diff-before">{c.before}</del></div>
                      <div className="px-3 py-1.5 bg-emerald-50 text-emerald-800"><span className="mr-2 select-none font-mono">+</span><ins className="no-underline" data-testid="diff-after">{c.value}</ins></div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No copy changes left to apply. Live content is unchanged.</p>
              )}

              <details className="mt-4 text-xs text-slate-500">
                <summary className="cursor-pointer">Raw JSON patch</summary>
                <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-3 text-slate-100">{JSON.stringify({ summary: proposal.summary, changes: proposal.raw }, null, 2)}</pre>
              </details>

              <div className="mt-4 flex gap-2">
                <Button onClick={approve} disabled={pending || proposal.evaluation.allowed.length === 0} data-testid="approve">Approve &amp; publish</Button>
                <Button variant="outline" onClick={() => setProposal(null)} disabled={pending}>Discard</Button>
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Version history</h2>
              <Button variant="outline" onClick={doRollback} disabled={pending || version === 1} data-testid="rollback">Rollback</Button>
            </div>
            <ol className="mt-3 space-y-2 text-sm" data-testid="history">
              {[...history].reverse().map((h) => (
                <li key={h.v} className="flex gap-2">
                  <Badge tone={h.v === version ? 'green' : 'slate'}>v{h.v}</Badge>
                  <span className="text-slate-700">{h.note}</span>
                </li>
              ))}
            </ol>
            {version > 1 && (
              <button onClick={doReset} disabled={pending} className="mt-3 text-xs text-slate-500 underline">Reset to seeded baseline</button>
            )}
            <p className="mt-3 text-xs text-slate-400">Versions are stored in a cookie in your browser — your edits are private to you and reset if cookies are cleared.</p>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Live copy preview</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {content.tiers.map((t) => (
                <li key={t.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex justify-between">
                    <span className="font-medium" data-testid={`preview-name-${t.id}`}>{t.name}</span>
                    <span className="flex items-center gap-1 text-slate-600">🔒 {usd(t.basePrice)}/mo</span>
                  </div>
                  <p className="text-slate-600" data-testid={`preview-tagline-${t.id}`}>{t.tagline}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">🔒 Prices are authoritative and outside the AI&apos;s reach.</p>
          </Card>
        </div>
      </div>
    </main>
  );
}
