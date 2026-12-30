import type { ReactNode } from 'react';

import { type RegisterPageBack, PageBackContext } from './pageBackContext';

export function PageBackScope({
  enabled = true,
  register,
  defaultLabel,
  children,
}: {
  enabled?: boolean;
  register: RegisterPageBack;
  defaultLabel?: string;
  children: ReactNode;
}) {
  return <PageBackContext value={enabled ? { register, defaultLabel } : null}>{children}</PageBackContext>;
}
