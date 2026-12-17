import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import { reactPlugins } from './vite.react.ts';

export default defineConfig({
  plugins: [...reactPlugins(), tailwindcss()],
  // `@/` is `src/`: imports that leave their folder name the place from the root.
  // tsconfig.app.json and tests/support/loader.mjs say the same.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
