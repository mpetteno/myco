/*
 * Today's day key, worked out again when the window regains focus or the page is shown again, so
 * a planner left open past midnight takes the new day. A request works out the day when it starts.
 */

import { useEffect, useState } from 'react';

import { dayKey } from '@/domain/records/gardenHistory';

export function useToday(): string {
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    const update = () => {
      if (document.visibilityState !== 'hidden') setToday(dayKey());
    };
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}
