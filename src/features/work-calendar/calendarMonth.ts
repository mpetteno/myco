import { parseDay } from '@/features/history/gardenHistory';

export function monthGridDates(month: string) {
  const first = parseDay(`${month}-01`)!;
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date;
  });
}
