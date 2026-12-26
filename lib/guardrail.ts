import { ContentModel, getAt, Change } from './content';

export interface BlockedChange {
  path: string;
  value: unknown;
  reason: string;
}

export interface Evaluation {
  allowed: Array<Change & { before: string }>;
  blocked: BlockedChange[];
}

const MAX_LEN = 160;

/** Only these fields are copy. Everything else (prices, ids, structure) is off-limits. */
export function isCopyPath(path: string, model: ContentModel): boolean {
  const p = path.split('.');
  if (p[0] === 'hero') return p.length === 2 && (p[1] === 'headline' || p[1] === 'subhead');
  if (p[0] === 'tiers') {
    if (!model.tiers.some((t) => t.id === p[1])) return false;
    if (p.length === 3) return p[2] === 'name' || p[2] === 'tagline';
    if (p.length === 4 && p[2] === 'features') {
      const t = model.tiers.find((x) => x.id === p[1])!;
      const i = Number(p[3]);
      return Number.isInteger(i) && i >= 0 && i < t.features.length;
    }
    return false;
  }
  if (p[0] === 'addons') {
    if (!model.addons.some((a) => a.id === p[1])) return false;
    return p.length === 3 && (p[2] === 'label' || p[2] === 'description');
  }
  return false;
}

const PRICE_TEXT = /\$\s?\d|\d[\d,.]*\s?(usd|dollars?|\/\s?mo|per month|k\b)|%\s?off|\bfree\b/i;

export function mentionsPricing(instruction: string): boolean {
  return /\b(price|pricing|cost|costs|cheaper|discount|charge|fee|rate)\b|\$\s?\d/i.test(instruction);
}

/** Server- and client-side guardrail. The server re-runs it on Approve, so a forged request cannot bypass it. */
export function evaluateChanges(raw: unknown, model: ContentModel): Evaluation {
  const out: Evaluation = { allowed: [], blocked: [] };
  if (!Array.isArray(raw)) return out;
  for (const item of raw.slice(0, 20)) {
    const path = typeof item?.path === 'string' ? item.path.trim() : '';
    const value = item?.value;
    if (!path) {
      out.blocked.push({ path: '(missing path)', value, reason: 'Change has no target field.' });
      continue;
    }
    const last = path.split('.').pop() ?? '';
    if (/price|cost|discount|amount/i.test(path) || typeof value === 'number') {
      out.blocked.push({
        path,
        value,
        reason: `Pricing is authoritative — "${last}" can only be changed in the pricing source, never by the AI.`,
      });
      continue;
    }
    if (!isCopyPath(path, model)) {
      out.blocked.push({ path, value, reason: `"${path}" is not a copy field. The AI may only edit names, taglines, features and labels.` });
      continue;
    }
    if (typeof value !== 'string' || !value.trim()) {
      out.blocked.push({ path, value, reason: 'Copy must be non-empty text.' });
      continue;
    }
    if (value.length > MAX_LEN) {
      out.blocked.push({ path, value, reason: `Copy longer than ${MAX_LEN} characters.` });
      continue;
    }
    if (/[<>]/.test(value)) {
      out.blocked.push({ path, value, reason: 'Markup is not allowed — copy must be plain text.' });
      continue;
    }
    if (PRICE_TEXT.test(value)) {
      out.blocked.push({ path, value, reason: 'Copy may not introduce price figures or discounts.' });
      continue;
    }
    const before = String(getAt(model, path) ?? '');
    if (before === value.trim()) continue;
    out.allowed.push({ path, value: value.trim(), before });
  }
  return out;
}

export function describePath(path: string, model: ContentModel): string {
  const p = path.split('.');
  if (p[0] === 'tiers') {
    const t = model.tiers.find((x) => x.id === p[1]);
    const who = t ? `${t.name} tier` : p[1];
    if (p[2] === 'features') return `${who} · feature ${Number(p[3]) + 1}`;
    return `${who} · ${p[2]}`;
  }
  if (p[0] === 'addons') {
    const a = model.addons.find((x) => x.id === p[1]);
    return `${a ? a.label : p[1]} add-on · ${p[2]}`;
  }
  if (p[0] === 'hero') return `Page header · ${p[1]}`;
  return path;
}
