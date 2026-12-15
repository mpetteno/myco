/*
 * Whether the person administers the catalogue, read once for the catalogue page with one cheap
 * request. A failure is kept, so the page can say the administrator sections are hidden and try
 * again.
 */

import { useEffect, useState } from 'react';

import { isCatalogueAdmin } from '@/features/catalogue/api/catalogueRepository';

/** The administrator flag, whether its read failed, and a way to read it again. */
export type CatalogueAdmin = { readonly value: boolean; readonly failed: boolean; readonly retry: () => void };

/** Reads the flag for the user, again on retry. */
export function useCatalogueAdmin(userId: string): CatalogueAdmin {
  const [state, setState] = useState({ value: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    isCatalogueAdmin(userId).then(
      (value) => {
        if (alive) setState({ value, failed: false });
      },
      () => {
        if (alive) setState({ value: false, failed: true });
      },
    );
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
