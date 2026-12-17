import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

import { reactPlugins } from './config/vite/react.ts';
import { supabaseProxy } from './config/vite/supabase.ts';

export default defineConfig(({ mode }) => ({
  plugins: [...reactPlugins(), tailwindcss()],
  // `@/` is `src/`: imports that leave their folder name the place from the root.
  // config/typescript/tsconfig.app.json and tests/support/loader.mjs say the same.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The app under the dev server asks its own host for Supabase (src/shared/supabase/address.ts).
  server: { proxy: supabaseProxy(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL) },
}));
