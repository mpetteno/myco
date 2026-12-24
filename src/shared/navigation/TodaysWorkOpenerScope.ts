/*
 * How the workspace menu opens today's work of the garden it is drawn in. A garden's page provides
 * it on a computer, where the work has no tab of its own as it has on a phone. Null elsewhere,
 * where the menu has no such entry.
 */

import { createContext } from 'react';

export const TodaysWorkOpenerScope = createContext<(() => void) | null>(null);
