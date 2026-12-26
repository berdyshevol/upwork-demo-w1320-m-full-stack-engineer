'use client';
import { useEffect, useMemo, useState } from 'react';
import { ANNUAL_DISCOUNT, usd, type ContentModel } from '@/lib/content';
import { computeTotals, selectionToQuery, type Selection } from '@/lib/selection';
import { Badge, Button, Card, cx } from '@/components/ui';

export default function Builder({ content, initial, copyVersion }: { content: ContentModel; initial: Selection; copyVersion: number }) {
  const [sel, setSel] = useState<Selection>(initial);
  const [copied, setCopied] = useState(false);
  const totals = useMemo(() => computeTotals(sel, content), [sel, content]);

  useEffect(() => {
    const qs = selectionToQuery(sel);
    if (window.location.search !== `?${qs}`) window.history.replaceState(null, '', `?${qs}`);
  }, [sel]);

  const toggleAddon = (id: string) =>
    setSel((s) => ({ ...s, addons: s.addons.includes(id) ? s.addons.filter((x) => x !== id) : [...s.addons, id] }));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      /* clipboard may be blocked; the URL bar already holds the link */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 pb-40 lg:pb-8">
      <div className="mb-8 max-w-3xl">
        <div className="mb-2 flex items-center gap-2">
          <Badge tone="indigo">Coverage builder</Badge>
          <Badge data-testid="copy-version">Copy v{copyVersion}</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl" data-testid="hero-headline">{content.hero.headline}</h1>
        <p className="mt-3 text-slate-600">{content.hero.subhead}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          <section aria-labelledby="tiers-h">
            <h2 id="tiers-h" className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">1 · Choose a service tier</h2>
            <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Service tier">
              {content.tiers.map((t) => {
                const active = sel.tier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`tier-${t.id}`}
                    onClick={() => setSel((s) => ({ ...s, tier: t.id }))}
                    className={cx(
                      'flex flex-col rounded-xl border bg-white p-5 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                      active ? 'border-indigo-600 ring-2 ring-indigo-600' : 'border-slate-200 hover:border-slate-400',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-semibold" data-testid={`tier-name-${t.id}`}>{t.name}</span>
                      {t.id === 'growth' && <Badge tone="indigo">Most chosen</Badge>}
                    </div>
                    <p className="mt-1 min-h-[3rem] text-sm text-slate-600" data-testid={`tier-tagline-${t.id}`}>{t.tagline}</p>
                    <p className="mt-3">
                      <span className="text-2xl font-bold" data-testid={`tier-price-${t.id}`}>{usd(t.basePrice)}</span>
                      <span className="text-sm text-slate-500"> / month</span>
                    </p>
                    <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                      {t.features.map((f, i) => (
                        <li key={i} className="flex gap-2"><span className="text-emerald-600">✓</span>{f}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="addons-h">
            <h2 id="addons-h" className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">2 · Add services</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {content.addons.map((a) => {
                const on = sel.addons.includes(a.id);
                return (
                  <label
                    key={a.id}
                    className={cx('flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4', on ? 'border-indigo-600 bg-indigo-50/40' : 'border-slate-200')}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-indigo-600"
                      checked={on}
                      onChange={() => toggleAddon(a.id)}
                      data-testid={`addon-${a.id}`}
                      aria-label={a.label}
                    />
                    <span className="flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{a.label}</span>
                        <span className="text-sm font-semibold">+{usd(a.price)}/mo</span>
                      </span>
                      <span className="block text-sm text-slate-600">{a.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="fixed inset-x-0 bottom-0 z-20 lg:static">
          <Card className="rounded-b-none border-x-0 p-4 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] lg:sticky lg:top-6 lg:rounded-xl lg:border-x lg:p-5 lg:shadow-sm" data-testid="summary">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your coverage</h2>
              <div className="flex rounded-md bg-slate-100 p-0.5 text-xs font-medium" role="group" aria-label="Billing period">
                <button type="button" data-testid="billing-monthly" aria-pressed={!sel.annual} onClick={() => setSel((s) => ({ ...s, annual: false }))} className={cx('rounded px-2.5 py-1', !sel.annual && 'bg-white shadow')}>Monthly</button>
                <button type="button" data-testid="billing-annual" aria-pressed={sel.annual} onClick={() => setSel((s) => ({ ...s, annual: true }))} className={cx('rounded px-2.5 py-1', sel.annual && 'bg-white shadow')}>Annual −{Math.round(ANNUAL_DISCOUNT * 100)}%</button>
              </div>
            </div>
            <ul className="mt-3 hidden space-y-1 text-sm lg:block">
              <li className="flex justify-between"><span data-testid="summary-tier">{totals.tier.name}</span><span>{usd(totals.tier.basePrice)}</span></li>
              {totals.addons.map((a) => (
                <li key={a.id} className="flex justify-between text-slate-600"><span>{a.label}</span><span>+{usd(a.price)}</span></li>
              ))}
            </ul>
            <div className="mt-3 flex items-end justify-between border-t border-slate-200 pt-3">
              <div>
                <p className="text-xs text-slate-500">{sel.annual ? 'Billed annually' : 'Billed monthly'}</p>
                <p className="text-2xl font-bold">
                  <span data-testid="total-amount">{usd(sel.annual ? totals.annual : totals.monthly)}</span>
                  <span className="text-sm font-normal text-slate-500" data-testid="total-period">{sel.annual ? ' / year' : ' / month'}</span>
                </p>
                {sel.annual && (
                  <p className="text-xs text-emerald-700" data-testid="savings">You save {usd(totals.savings)} vs monthly</p>
                )}
              </div>
              <Button variant="outline" onClick={copyLink} data-testid="copy-link" className="shrink-0">{copied ? 'Link copied' : 'Copy link'}</Button>
            </div>
            <p className="mt-2 hidden text-xs text-slate-500 lg:block">The link encodes this exact configuration — send it to a colleague.</p>
          </Card>
        </aside>
      </div>
    </main>
  );
}
