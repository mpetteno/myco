import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { serializeCalendar, titleWithAreaNumbers } from '../../../supabase/functions/calendar-sync/ical.ts';
import {
  importCalendarSigningKey,
  signCalendarToken,
  verifyCalendarToken,
} from '../../../supabase/functions/calendar-sync/token.ts';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

test('calendar tokens can be copied again and reject tampering or a different signing key', async () => {
  const key = await importCalendarSigningKey('1'.repeat(64));
  const id = crypto.randomUUID();
  const token = await signCalendarToken(key, id);
  assert.equal(await signCalendarToken(key, id), token);
  assert.equal(await verifyCalendarToken(key, token), id);
  assert.equal(await verifyCalendarToken(key, token.replace(id, crypto.randomUUID())), null);
  assert.equal(
    await verifyCalendarToken(key, await signCalendarToken(await importCalendarSigningKey('2'.repeat(64)), id)),
    null,
  );
  assert.equal(await verifyCalendarToken(key, token + '/extra'), null);
});

test('the signing key is 64 lowercase hex characters, used as the 32 bytes they spell', async () => {
  const secret = '0123456789abcdef'.repeat(4);
  assert.equal(await importCalendarSigningKey(secret.toUpperCase()), null);
  assert.equal(await importCalendarSigningKey(secret.slice(1)), null);
  const id = crypto.randomUUID();
  const raw = await crypto.subtle.importKey(
    'raw',
    Buffer.from(secret, 'hex'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = Buffer.from(
    await crypto.subtle.sign('HMAC', raw, new TextEncoder().encode('myco-calendar-v1:' + id)),
  );
  const key = await importCalendarSigningKey(secret);
  assert.equal(await verifyCalendarToken(key, `${id}.${signature.toString('hex')}`), id);
});

test('feed contains all-day events with stable IDs and safely folded UTF-8 lines', () => {
  const event = {
    id: 'task-123',
    title: '🌱'.repeat(22) + ', sow; water\\check\r\nEND:VEVENT',
    day: '2026-03-29',
    updated_at: '2026-03-28T17:22:05.321+00:00',
  };
  const calendar = { name: 'Orto, test', events: [event] };
  const feed = serializeCalendar(calendar);
  assert.ok(feed.endsWith('END:VCALENDAR\r\n'));
  assert.ok(feed.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  const unfolded = feed.replaceAll('\r\n ', '');
  assert.ok(unfolded.includes('X-WR-CALNAME:Orto\\, test\r\n'));
  assert.ok(unfolded.includes('DTSTART;VALUE=DATE:20260329\r\n'));
  assert.ok(unfolded.includes('DTSTAMP:20260328T172205Z\r\n'));
  assert.ok(unfolded.includes('SUMMARY:' + '🌱'.repeat(22) + '\\, sow\\; water\\\\check\\nEND:VEVENT\r\n'));
  assert.ok(
    serializeCalendar({ ...calendar, events: [{ ...event, day: '2026-03-30' }] }).includes('UID:task-123@myco\r\n'),
  );
  const empty = serializeCalendar({ ...calendar, events: [] });
  assert.match(empty, /BEGIN:VTIMEZONE/);
  assert.doesNotMatch(empty, /BEGIN:VEVENT/);
});

// Events whose titles hold the mark of their areas' numbers, with and without numbers.
const marked = (title, area_numbers) => ({
  id: title,
  title,
  area_numbers,
  day: '2026-03-29',
  updated_at: '2026-03-28T17:22:05.321+00:00',
});

const markedEvents = [
  marked('Mulch · Tomato · Area {#}', '3'),
  marked('Mulch · Areas {#} · Layer 1', '2–4, 6'),
  marked('Remove plants · Area {#}, then Area {#} again', '1'),
  marked('A title a person typed: {#}', null),
  marked('Weeding', undefined),
];

test('an event says its title with the numbers of its areas, and never with their mark', () => {
  const summaries = serializeCalendar({ name: 'Garden', events: markedEvents })
    .replaceAll('\r\n ', '')
    .split('\r\n')
    .filter((line) => line.startsWith('SUMMARY:'));
  assert.deepEqual(summaries, [
    'SUMMARY:Mulch · Tomato · Area 3',
    'SUMMARY:Mulch · Areas 2–4\\, 6 · Layer 1',
    'SUMMARY:Remove plants · Area 1\\, then Area 1 again',
    'SUMMARY:A title a person typed: ',
    'SUMMARY:Weeding',
  ]);
});

test('the feed puts the numbers in a title as the app does when it shows a saved text', async () => {
  // The function has its own copy of what the app shows a saved text through.
  const { withAreaNumbers } = await loadModule('src/domain/activities/areaMark.ts', 'feed-area-mark');
  for (const { title, area_numbers } of markedEvents)
    assert.equal(titleWithAreaNumbers(title, area_numbers), withAreaNumbers(title, area_numbers ?? undefined));
});
