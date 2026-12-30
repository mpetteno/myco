/** Waits until the work already queued has run: one turn of the event loop. */
export const tick = () => new Promise((resolve) => setImmediate(resolve));
