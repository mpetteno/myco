/*
 * Writes a garden's feed as iCalendar text: one all-day event per entry, with a UID that stays
 * the same between reads so a calendar app updates the event it already has. Text is escaped,
 * and lines are folded at 75 bytes and end in CRLF, as RFC 5545 asks.
 * See docs/activities.md, "Calendar sync".
 */

export type CalendarFeed = {
  name: string;
  events: { id: string; title: string; day: string; updated_at: string }[];
};

const encoder = new TextEncoder();

function escapeText(value: string) {
  return (
    value
      .replace(/\r\n?/g, '\n')
      .replace(/[\\;,\n]/g, (character) => {
        if (character === '\n') return '\\n';
        return '\\' + character;
      })
      // oxlint-disable-next-line no-control-regex -- control characters are not valid in calendar text, so they are removed
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
  );
}

function fold(line: string) {
  let folded = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      folded += '\r\n ';
      bytes = 1;
    }
    folded += character;
    bytes += size;
  }
  return folded;
}

export function serializeCalendar({ name, events }: CalendarFeed) {
  const title = escapeText(name);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Myco//Garden activities//EN',
    'CALSCALE:GREGORIAN',
    'NAME:' + title,
    'X-WR-CALNAME:' + title,
  ];
  // iCalendar requires a component even when no events match the saved filters.
  if (!events.length)
    lines.push(
      'BEGIN:VTIMEZONE',
      'TZID:Etc/UTC',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0000',
      'TZOFFSETTO:+0000',
      'END:STANDARD',
      'END:VTIMEZONE',
    );
  for (const event of events) {
    const stamp = new Date(event.updated_at).toISOString().replace(/[-:]|\.\d{3}/g, '');
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + event.id + '@myco',
      'DTSTAMP:' + stamp,
      'LAST-MODIFIED:' + stamp,
      'DTSTART;VALUE=DATE:' + event.day.replaceAll('-', ''),
      'SUMMARY:' + escapeText(event.title),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
