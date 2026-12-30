/*
 * One copied value, kept in state so that every Paste is drawn again with a copy. It is a clone:
 * a later change of what was copied does not change it. It is lost when the screen that holds
 * it goes.
 */

import { useState } from 'react';

export type Clipboard<Value> = {
  /** The last value copied, or null before the first. */
  readonly copied: Value | null;
  readonly copy: (value: Value) => void;
};

export function useClipboard<Value>(): Clipboard<Value> {
  const [copied, setCopied] = useState<Value | null>(null);
  return { copied, copy: (value) => setCopied(structuredClone(value)) };
}
