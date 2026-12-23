import { useState } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

/**
 * What is selected on a drawing, read aloud when something else is selected, as with the arrow keys:
 * the drawing itself says nothing to a screen reader. An edit of what is selected says nothing. It stays in the page while empty, and has no status
 * role, so that a page's status lines stay the only statuses in it.
 */
export function SelectionStatus({ selectedId, text }: { selectedId: string | null; text: string }) {
  const { locale } = useI18n();
  const [said, setSaid] = useState(text);
  if (useChanged([selectedId, locale])) setSaid(text);
  return (
    <p aria-live="polite" data-selection-status className="sr-only">
      {said}
    </p>
  );
}
