import { createContext } from 'react';

export type ScreenNavigation = { canLeave: boolean; leave: () => void };
export const ScreenNavigationScope = createContext<ScreenNavigation | null>(null);
