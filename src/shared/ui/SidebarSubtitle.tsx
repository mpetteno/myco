import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

import { subduedText } from './classNames';

/** A line under the title of an `EditorSidebar`, given as its `header`. On a phone it stands above the page's content. */
export function SidebarSubtitle({ children }: { children: string }) {
  const phone = usePhoneLayout();
  // In the panel's header it takes the line under the title, close to it.
  const place = phone ? subduedText : '-mt-1 pb-1';
  return <p className={`min-w-0 basis-full text-sm break-words ${place}`}>{children}</p>;
}
