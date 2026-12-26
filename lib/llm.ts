'use client';
import type { Byok } from './byok';
import type { ContentModel } from './content';
import { buildPrompt, parsePatch, seededPatch, type RawPatch } from './patch';

/** Returns an AI SDK model for the visitor's own key. Browser → provider directly; never via our server. */
export async function getModel(cfg: Byok) {
  const base = { apiKey: cfg.apiKey, dangerouslyAllowBrowser: true };
  if (cfg.provider === 'anthropic') {
    const { createAnthropic } = await import('@ai-sdk/anthropic');
    const settings = { ...base, headers: { 'anthropic-dangerous-direct-browser-access': 'true' } };
    return createAnthropic(settings)(cfg.model);
  }
  if (cfg.provider === 'openai') {
    const { createOpenAI } = await import('@ai-sdk/openai');
    return createOpenAI(base)(cfg.model);
  }
  if (cfg.provider === 'google') {
    const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
    return createGoogleGenerativeAI(base)(cfg.model);
  }
  throw new Error(`Unknown provider ${cfg.provider}`);
}

/** Proposes a JSON patch with the visitor's key. provider "mock" is the deterministic test model. */
export async function proposeWithByok(cfg: Byok, instruction: string, content: ContentModel): Promise<RawPatch> {
  if (cfg.provider === 'mock') return seededPatch(instruction, content);
  const { generateText } = await import('ai');
  const model = await getModel(cfg);
  const { system, prompt } = buildPrompt(instruction, content);
  const { text } = await generateText({ model, system, prompt, maxRetries: 1 });
  return parsePatch(text);
}
