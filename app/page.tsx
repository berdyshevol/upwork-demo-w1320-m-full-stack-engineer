import { applyOverlay } from '@/lib/content';
import { readState, currentOverlay, currentVersion } from '@/lib/store';
import { parseSelection } from '@/lib/selection';
import Builder from '@/components/Builder';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const state = await readState();
  const content = applyOverlay(currentOverlay(state));
  const initial = parseSelection(await searchParams, content);
  return <Builder content={content} initial={initial} copyVersion={currentVersion(state)} />;
}
