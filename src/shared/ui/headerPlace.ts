/*
 * Where a sidebar's header slot stands: in the header of a panel, under the title, or in the
 * row of tools of a page. A panel and a sheet's row of tools each say which, and a subtitle in the
 * slot takes its look from it, whatever the width of the window.
 */

import { createContext, useContext } from 'react';

export type HeaderPlace = 'panel' | 'tools';

export const HeaderPlaceContext = createContext<HeaderPlace>('panel');

export function useHeaderPlace(): HeaderPlace {
  return useContext(HeaderPlaceContext);
}
