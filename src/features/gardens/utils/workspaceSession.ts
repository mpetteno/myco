/*
 * What a browser tab remembers between reloads, in session storage and per signed-in account:
 * the garden it had open last, for the plain address, which names none. Everything else about
 * where the person is lives in the address (docs/architecture.md, "Addresses"). The workspace
 * works without storage.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

export function readActiveGarden(userId: string): string | null {
  return read(`myco:workspace:${userId}:garden`);
}

/** Remembers the garden the tab has open, or with `null` forgets it. */
export function writeActiveGarden(userId: string, gardenId: string | null): void {
  write(`myco:workspace:${userId}:garden`, gardenId);
}

function read(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // The workspace can still operate when tab storage is unavailable.
  }
}
