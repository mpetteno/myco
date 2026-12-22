/*
 * The app mounts every screen inside the workspace's navigation, which holds the leave prompt
 * and the menu's places; a screen with none above it fails. A test mounts its screen the same way.
 */

import { createElement, render } from './dom.mjs';

/**
 * `element` inside the navigation of the bundle `modules` (each bundle has its own React context),
 * on `destination`, where the menu's moves go nowhere.
 */
export const inWorkspace = ({ WorkspaceNavigation }, element, destination = 'gardens') =>
  createElement(WorkspaceNavigation, { destination, onNavigate() {} }, element);

/** `render` of dom.mjs, drawing every element `inWorkspace` of the bundle `modules`. */
export const renderInWorkspace = (modules) => (element) => render(element && inWorkspace(modules, element));
