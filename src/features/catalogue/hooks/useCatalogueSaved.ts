/*
 * What every catalogue save, removal and import does once the server has answered: the whole
 * catalogue is marked out of date and the parts on screen are read again, so that every screen
 * shows the saved state and the next save starts from its version. The caller waits for it
 * while its form is still busy. See docs/architecture.md, "Loaded data".
 */

import { useQueryClient } from '@tanstack/react-query';

import { catalogueSaved } from '@/features/catalogue/api/queries';

/** Reads the catalogue again after a save; rejects, saying the save worked, when a read fails. */
export function useCatalogueSaved(): () => Promise<void> {
  const client = useQueryClient();
  return () => catalogueSaved(client);
}
