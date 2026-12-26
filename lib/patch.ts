import type { ContentModel } from './content';

export interface RawPatch {
  summary: string;
  changes: Array<{ path: string; value: unknown }>;
}

export type PatchSource = 'byok' | 'shared' | 'seeded' | 'mock';

/** Compact prompt — the shared gateway caps request bodies. */
export function buildPrompt(instruction: string, model: ContentModel): { system: string; prompt: string } {
  const fields: Record<string, string | number> = {};
  fields['hero.headline'] = model.hero.headline;
  for (const t of model.tiers) {
    fields[`tiers.${t.id}.name`] = t.name;
    fields[`tiers.${t.id}.tagline`] = t.tagline;
    t.features.forEach((f, i) => (fields[`tiers.${t.id}.features.${i}`] = f));
    fields[`tiers.${t.id}.basePrice`] = t.basePrice;
  }
  for (const a of model.addons) {
    fields[`addons.${a.id}.label`] = a.label;
    fields[`addons.${a.id}.description`] = a.description;
    fields[`addons.${a.id}.price`] = a.price;
  }
  const system =
    'You edit marketing copy in a JSON content model. Reply with ONLY a JSON object, no prose, no markdown: ' +
    '{"summary":"<one sentence>","changes":[{"path":"<field path>","value":<new value>}]}. ' +
    'Use only paths from the model. Express exactly what the user asked, even if it targets prices; a separate guardrail decides what is allowed. ' +
    'Never output HTML.';
  const prompt = `Content model fields:\n${JSON.stringify(fields)}\n\nInstruction: ${instruction}`;
  return { system, prompt };
}

/** Extracts the first JSON object from an LLM reply and normalises it. Throws if none. */
export function parsePatch(text: string): RawPatch {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Model reply contained no JSON patch.');
  const obj = JSON.parse(cleaned.slice(start, end + 1)) as Partial<RawPatch>;
  const changes = Array.isArray(obj.changes)
    ? obj.changes.filter((c) => c && typeof c === 'object').map((c) => ({ path: String(c.path ?? ''), value: c.value }))
    : [];
  return { summary: typeof obj.summary === 'string' ? obj.summary.slice(0, 240) : 'Proposed copy edit', changes };
}

const PUNCHY: Record<string, string> = {
  starter: 'Enterprise-grade security leadership from day one.',
  growth: 'Your security program, run for you.',
  enterprise: 'An embedded security executive, on call.',
};

function findTier(instruction: string, model: ContentModel) {
  const lower = instruction.toLowerCase();
  return model.tiers.find((t) => lower.includes(t.name.toLowerCase()) || lower.includes(t.id));
}

/**
 * Deterministic rule-based patch. Used as the labeled seeded fallback (FR10) and as the
 * "mock" provider in tests. It is NOT an LLM and the UI says so.
 */
export function seededPatch(instruction: string, model: ContentModel): RawPatch {
  const tier = findTier(instruction, model);
  const lower = instruction.toLowerCase();

  if (/\b(price|pricing|cost|cheaper|discount)\b|\$\s?\d/.test(lower)) {
    const t = tier ?? model.tiers[1];
    const num = Number((instruction.match(/\$?\s?(\d[\d,]*)/)?.[1] ?? '').replace(/,/g, ''));
    return {
      summary: `Change the ${t.name} tier price${num ? ` to ${num}` : ''}.`,
      changes: [{ path: `tiers.${t.id}.basePrice`, value: num || Math.round(t.basePrice * 0.8) }],
    };
  }

  const changes: RawPatch['changes'] = [];
  const rename =
    instruction.match(/(?:call it|rename(?:\s+it)?(?:\s+\w+){0,4}?\s+to|renamed? to|name it)\s+["'“]?([A-Za-z][\w-]*)/i);
  const t = tier ?? model.tiers[0];
  if (rename) changes.push({ path: `tiers.${t.id}.name`, value: rename[1] });
  if (/tagline|punch|shorten|shorter|snappier|tighten/.test(lower)) {
    changes.push({ path: `tiers.${t.id}.tagline`, value: PUNCHY[t.id] ?? 'Security leadership, simplified.' });
  }
  if (changes.length === 0) {
    // Canned demo patch: the scenario from the brief.
    return {
      summary: 'Rename Starter to Foundations and give it a punchier tagline.',
      changes: [
        { path: 'tiers.starter.name', value: 'Foundations' },
        { path: 'tiers.starter.tagline', value: PUNCHY.starter },
      ],
    };
  }
  return { summary: `Copy edit for the ${t.name} tier.`, changes };
}
