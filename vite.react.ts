/*
 * The plugins that turn the app's React sources into what ships: Fast Refresh and the JSX
 * settings, then the React Compiler. One list, for vite.config.ts and for the loader of the
 * tests (tests/support/loader.mjs), so a test runs the code the app ships.
 */

import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import type { PluginOption } from 'vite';

/**
 * The React plugins, in order. `around` wraps the plugin that runs the compiler: the test loader
 * uses it to keep what was compiled. A build of the app passes nothing and always compiles.
 */
export const reactPlugins = (
  around: (compiler: PluginOption) => PluginOption = (compiler) => compiler,
): PluginOption[] => [react(), around(babel({ presets: [reactCompilerPreset()] }))];
