import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement, createRoot, setRoot, unmount } from '../../support/ui/dom.mjs';

const { useShownMonth } = await loadModule('src/features/planning/hooks/useShownMonth.ts', 'shown-month', {
  external: ['react', 'react/jsx-runtime', 'react-dom'],
}).catch(() => ({}));

after(cleanupModules);

test(
  'a calendar shows the month of its day, keeps a step to another month, and keeps it when the day is cleared',
  { todo: 'red: one way for the planner calendars to keep their month (Stage 6)' },
  async () => {
    let shown;
    function Probe({ day }) {
      shown = useShownMonth(day, '2027-05-02');
      return null;
    }
    const root = setRoot(createRoot(document.getElementById('root')));
    const draw = (day) => act(async () => root.render(createElement(Probe, { day })));
    await draw(undefined);
    assert.equal(shown[0], '2027-05', 'no day yet: the fallback month');
    await draw('2027-03-10');
    assert.equal(shown[0], '2027-03');
    await act(async () => shown[1]('2027-06'));
    await draw('2027-03-10');
    assert.equal(shown[0], '2027-06', 'the same day keeps the step');
    await draw('2027-04-01');
    assert.equal(shown[0], '2027-04', 'a new day shows its month');
    await draw('');
    assert.equal(shown[0], '2027-04', 'a cleared day leaves the month where it was');
    await unmount();
  },
);
