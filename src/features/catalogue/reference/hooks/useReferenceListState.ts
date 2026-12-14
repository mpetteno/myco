/*
 * What the reference catalogue list keeps while an entry is open: the section shown, the search
 * and the last message. Choosing another section clears the search and the message.
 */

import { useState } from 'react';

import type { ReferenceTable } from '@/domain/catalogue/referenceModel';

export type ReferenceListState = {
  /** The section a parent fixes, else the one chosen. */
  readonly section: ReferenceTable;
  readonly chooseSection: (section: ReferenceTable) => void;
  readonly search: string;
  readonly setSearch: (search: string) => void;
  readonly message: string;
  readonly setMessage: (message: string) => void;
};

/** The section, search and message of the reference list. */
export function useReferenceListState(
  controlledSection: ReferenceTable | undefined,
  initialSection: ReferenceTable,
): ReferenceListState {
  const [selectedSection, setSection] = useState<ReferenceTable>(initialSection);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  function chooseSection(section: ReferenceTable): void {
    setSection(section);
    setSearch('');
    setMessage('');
  }
  return { section: controlledSection ?? selectedSection, chooseSection, search, setSearch, message, setMessage };
}
