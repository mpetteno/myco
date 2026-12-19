import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { cardOpening } = await loadModule('src/features/planning/utils/cardOpening.ts', 'card-opening').catch(
  () => ({}),
);

after(cleanupModules);

const draft = (id, plannedDate) => ({ kind: 'draft', id, row: { id, plannedDate } });
const scheduled = (id, date) => ({ kind: 'scheduled', id, row: { id, date } });

const transplants = {
  kind: 'transplant-card',
  id: 'card-leek',
  items: [draft('leek-1', '2027-05-04'), scheduled('leek-2', '2027-05-09'), draft('leek-3', '')],
};

const sowings = { kind: 'sowing-card', id: 'card-basil', items: [draft('basil-1', '2027-03-01')] };

const cards = {
  sowingCardForItem: new Map([['basil-1', sowings]]),
  cardForItem: new Map(transplants.items.map((item) => [item.id, transplants])),
};

test(
  'an activity in a sowing card turns the card to it; one in a transplant card turns it to its day',
  { todo: 'red: the card an activity opens is worked out where the change is made (Stage 6)' },
  () => {
    assert.deepEqual(cardOpening('basil-1', cards), {
      focus: 'card-basil',
      sowing: { card: 'card-basil', id: 'basil-1' },
    });
    assert.deepEqual(cardOpening('leek-1', cards), {
      focus: 'card-leek',
      day: { card: 'card-leek', day: '2027-05-04' },
    });
    assert.deepEqual(cardOpening('leek-2', cards), {
      focus: 'card-leek',
      day: { card: 'card-leek', day: '2027-05-09' },
    });
    assert.deepEqual(cardOpening('leek-3', cards), { focus: 'card-leek' }, 'an undated transplant keeps the shown day');
    assert.deepEqual(cardOpening('weeding', cards), { focus: 'weeding' }, 'an activity of its own is focused itself');
  },
);
