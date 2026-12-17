import { subduedText } from './classNames';
import { useHeaderPlace } from './headerPlace';

/**
 * A line under the title of an `EditorSidebar`, given as its `header`. In a page's row of tools,
 * on a phone, it stands above the page's content.
 */
export function SidebarSubtitle({ children }: { children: string }) {
  // In the panel's header it takes the line under the title, close to it.
  const place = useHeaderPlace() === 'tools' ? subduedText : '-mt-1 pb-1';
  return <p className={`min-w-0 basis-full text-sm break-words ${place}`}>{children}</p>;
}
