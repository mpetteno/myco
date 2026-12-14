import { useContext } from 'react';
import type { ReactNode } from 'react';

import { PageBackContext } from './pageBackContext';

export function PageBackLabel({ label, children }: { label: string; children: ReactNode }) {
  const context = useContext(PageBackContext);
  return <PageBackContext value={context ? { ...context, defaultLabel: label } : null}>{children}</PageBackContext>;
}
