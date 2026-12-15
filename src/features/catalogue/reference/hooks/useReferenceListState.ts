/*
 * What the reference catalogue list keeps while an entry is open: the search and the last message.
 */

import { useState } from 'react';

export type ReferenceListState = {
  readonly search: string;
  readonly setSearch: (search: string) => void;
  readonly message: string;
  readonly setMessage: (message: string) => void;
};

/** The search and message of the reference list. */
export function useReferenceListState(): ReferenceListState {
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  return { search, setSearch, message, setMessage };
}
