import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { createUndoMessages, UndoMessagesContext } from './undoMessages';
import { UndoToast } from './UndoToast';

/** Holds the app's one Undo message for the screens inside it, and draws it over the page. */
export function UndoToastHost({ children }: { children: ReactNode }) {
  const [messages] = useState(createUndoMessages);
  useEffect(() => () => messages.dismiss(), [messages]);
  return (
    <UndoMessagesContext value={messages}>
      {children}
      <UndoToast page />
    </UndoMessagesContext>
  );
}
