/** Seeded, read-only content model. Pricing numbers here are authoritative and never AI-editable. */

export interface Tier {
  id: string;
  name: string;
  tagline: string;
  features: string[];
  basePrice: number; // USD / month
}

export interface AddOn {
  id: string;
  label: string;
  description: string;
  price: number; // USD / month
}

export interface ContentModel {
  hero: { headline: string; subhead: string };
  tiers: Tier[];
  addons: AddOn[];
}

export const ANNUAL_DISCOUNT = 0.15;

export const SEED: ContentModel = {
  hero: {
    headline: 'Build your vCISO coverage',
    subhead:
      'Pick a fractional security leadership tier, bolt on the services your auditors and customers ask for, and see the exact monthly or annual cost before you book a call.',
  },
  tiers: [
    {
      id: 'starter',
      name: 'Starter',
      tagline: 'Security leadership for teams shipping their first enterprise deal.',
      features: [
        'Named vCISO, 8 hours / month',
        'Security policy pack (12 core policies)',
        'Quarterly risk register review',
        'Security questionnaire support (up to 5 / quarter)',
      ],
      basePrice: 1500,
    },
    {
      id: 'growth',
      name: 'Growth',
      tagline: 'A fractional CISO who runs your program while you scale past Series A and into regulated buyers.',
      features: [
        'Named vCISO, 20 hours / month',
        'Board-ready security reporting',
        'Monthly risk register + remediation tracking',
        'Unlimited security questionnaires',
        'Vendor onboarding reviews',
      ],
      basePrice: 3500,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      tagline: 'Embedded security executive for multi-framework compliance and active threat programs.',
      features: [
        'Dedicated vCISO + analyst pod, 60 hours / month',
        'Multi-framework program (SOC 2, ISO 27001, HIPAA)',
        'Executive tabletop exercise each half',
        'Customer-facing trust calls',
        'Same-day escalation SLA',
      ],
      basePrice: 7500,
    },
  ],
  addons: [
    { id: 'ir247', label: '24/7 incident response', description: 'On-call responders with a 1-hour engagement SLA.', price: 1200 },
    { id: 'soc2', label: 'SOC 2 readiness', description: 'Gap assessment, control mapping and auditor hand-off.', price: 900 },
    { id: 'pentest', label: 'Annual penetration test', description: 'External + web app test, amortised monthly.', price: 650 },
    { id: 'training', label: 'Security awareness training', description: 'Phishing simulations and quarterly staff modules.', price: 300 },
    { id: 'vendor', label: 'Vendor risk reviews', description: 'Third-party due diligence for up to 10 vendors / quarter.', price: 450 },
  ],
};

/** A single copy edit: dotted path into the content model + new string value. */
export interface Change {
  path: string;
  value: string;
}

/** Overlay = the set of approved copy changes on top of SEED. */
export type Overlay = Change[];

export function getAt(model: ContentModel, path: string): unknown {
  const parts = path.split('.');
  if (parts[0] === 'hero') return (model.hero as Record<string, unknown>)[parts[1]];
  if (parts[0] === 'tiers' || parts[0] === 'addons') {
    const list = model[parts[0]] as unknown as Array<Record<string, unknown>>;
    const item = list.find((x) => x.id === parts[1]);
    if (!item) return undefined;
    const field = item[parts[2]];
    if (parts.length === 4 && Array.isArray(field)) return field[Number(parts[3])];
    return parts.length === 3 ? field : undefined;
  }
  return undefined;
}

/** Applies an overlay to a deep copy of the seed. Unknown paths are ignored. */
export function applyOverlay(overlay: Overlay, base: ContentModel = SEED): ContentModel {
  const model: ContentModel = JSON.parse(JSON.stringify(base));
  for (const { path, value } of overlay) {
    const p = path.split('.');
    if (p[0] === 'hero' && (p[1] === 'headline' || p[1] === 'subhead')) model.hero[p[1]] = value;
    if (p[0] === 'tiers') {
      const t = model.tiers.find((x) => x.id === p[1]);
      if (!t) continue;
      if (p[2] === 'name' || p[2] === 'tagline') t[p[2]] = value;
      if (p[2] === 'features' && p.length === 4) {
        const i = Number(p[3]);
        if (Number.isInteger(i) && i >= 0 && i < t.features.length) t.features[i] = value;
      }
    }
    if (p[0] === 'addons') {
      const a = model.addons.find((x) => x.id === p[1]);
      if (a && (p[2] === 'label' || p[2] === 'description')) a[p[2]] = value;
    }
  }
  return model;
}

/** Merge new changes into an overlay (later change on same path wins). */
export function mergeOverlay(overlay: Overlay, changes: Change[]): Overlay {
  const map = new Map(overlay.map((c) => [c.path, c.value]));
  for (const c of changes) map.set(c.path, c.value);
  // Drop entries that equal the seed value to keep the cookie small.
  return [...map.entries()]
    .filter(([path, value]) => getAt(SEED, path) !== value)
    .map(([path, value]) => ({ path, value }));
}

export const usd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
