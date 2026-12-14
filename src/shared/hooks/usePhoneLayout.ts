import { useEffect, useState } from 'react';

const phoneQuery =
  '(max-width: 639px), (max-width: 1023px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';

export function usePhoneLayout(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia?.(phoneQuery).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(phoneQuery);
    if (!query) return;
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}
