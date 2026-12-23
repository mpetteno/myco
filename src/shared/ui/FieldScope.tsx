import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
const FieldPrefixContext = createContext('');

/**
 * Puts `prefix` before the id of every field inside it. A screen that is kept while
 * hidden must not shadow the labels of the active one.
 */
export function FieldScope({ prefix, children }: { prefix: string; children: ReactNode }) {
  const parent = useContext(FieldPrefixContext);
  return <FieldPrefixContext value={parent + prefix}>{children}</FieldPrefixContext>;
}

export const useFieldPrefix = (): string => useContext(FieldPrefixContext);

/** `id` with the prefixes of the scopes around it. An id that already has them is left as it is. */
export function useScopedId(id: string): string {
  const prefix = useFieldPrefix();
  return prefix && !id.startsWith(prefix) ? prefix + id : id;
}
