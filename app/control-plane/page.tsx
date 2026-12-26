import { applyOverlay } from '@/lib/content';
import { readState, currentOverlay, currentVersion } from '@/lib/store';
import ControlPlane from '@/components/ControlPlane';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const state = await readState();
  const content = applyOverlay(currentOverlay(state));
  const history = [{ v: 1, note: 'Seeded baseline' }, ...state.versions.map(({ v, note }) => ({ v, note }))];
  return <ControlPlane content={content} version={currentVersion(state)} history={history} />;
}
