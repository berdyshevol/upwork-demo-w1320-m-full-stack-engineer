'use client';
import { useEffect, useState } from 'react';
import { BYOK_KEY, loadByok, PROVIDERS } from '@/lib/byok';
import { Button, Card } from '@/components/ui';

type P = (typeof PROVIDERS)[number]['id'];

export default function Settings() {
  const [provider, setProvider] = useState<P>('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(PROVIDERS[0].models[0]);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadByok();
    if (saved && saved.provider !== 'mock') {
      setProvider(saved.provider);
      setApiKey(saved.apiKey);
      setModel(saved.model);
    }
  }, []);

  const meta = PROVIDERS.find((p) => p.id === provider)!;

  function changeProvider(p: P) {
    setProvider(p);
    setModel(PROVIDERS.find((x) => x.id === p)!.models[0]);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!apiKey.trim()) return setStatus('Paste an API key first.');
    localStorage.setItem(BYOK_KEY, JSON.stringify({ provider, apiKey: apiKey.trim(), model }));
    setStatus(`Saved. AI edits now go straight from your browser to ${meta.label}.`);
  }

  function clear() {
    localStorage.removeItem(BYOK_KEY);
    setApiKey('');
    setStatus('Cleared. AI edits fall back to the shared (slow) path or a seeded patch.');
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">AI settings</h1>
      <p className="mt-1 text-sm text-slate-600">
        Bring your own key for instant AI copy edits. Your key is stored only in this browser&apos;s localStorage and is sent directly to the provider — never to this site&apos;s server.
        Without a key, edits run on the author&apos;s shared key, which is slow and queued.
      </p>
      <Card className="mt-6 p-5">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label htmlFor="provider" className="text-sm font-medium">Provider</label>
            <select id="provider" data-testid="provider" value={provider} onChange={(e) => changeProvider(e.target.value as P)} className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm">
              {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="apiKey" className="text-sm font-medium">{meta.label} API key</label>
            <input id="apiKey" data-testid="api-key" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm" placeholder="Paste your key" />
          </div>
          <div>
            <label htmlFor="model" className="text-sm font-medium">Model</label>
            <select id="model" data-testid="model" value={model} onChange={(e) => setModel(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm">
              {meta.models.map((m, i) => <option key={m} value={m}>{m}{i === 0 ? ' (default)' : ''}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" data-testid="save-key">Save</Button>
            <Button type="button" variant="outline" onClick={clear} data-testid="clear-key">Clear</Button>
          </div>
          {status && <p className="text-sm text-slate-700" role="status">{status}</p>}
        </form>
      </Card>
    </main>
  );
}
