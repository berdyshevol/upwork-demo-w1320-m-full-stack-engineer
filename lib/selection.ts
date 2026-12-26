import type { ContentModel } from './content';
import { ANNUAL_DISCOUNT } from './content';

export interface Selection {
  tier: string;
  addons: string[];
  annual: boolean;
}

type SP = Record<string, string | string[] | undefined>;

export function parseSelection(sp: SP, model: ContentModel): Selection {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) ?? '';
  const tier = model.tiers.some((t) => t.id === one('tier')) ? one('tier') : 'starter';
  const valid = new Set(model.addons.map((a) => a.id));
  const addons = [...new Set(one('addons').split(',').filter((id) => valid.has(id)))];
  return { tier, addons, annual: one('billing') === 'annual' };
}

export function selectionToQuery(s: Selection): string {
  const p = new URLSearchParams();
  p.set('tier', s.tier);
  if (s.addons.length) p.set('addons', s.addons.join(','));
  p.set('billing', s.annual ? 'annual' : 'monthly');
  return p.toString().replace(/%2C/g, ',');
}

export function computeTotals(s: Selection, model: ContentModel) {
  const tier = model.tiers.find((t) => t.id === s.tier) ?? model.tiers[0];
  const addons = model.addons.filter((a) => s.addons.includes(a.id));
  const monthly = tier.basePrice + addons.reduce((n, a) => n + a.price, 0);
  const annualList = monthly * 12;
  const annual = Math.round(annualList * (1 - ANNUAL_DISCOUNT));
  return { tier, addons, monthly, annualList, annual, savings: annualList - annual };
}
