import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

import { devPort } from './config/vite/devPort.ts';
import { headersPlugin } from './config/vite/headers.ts';
import { reactPlugins } from './config/vite/react.ts';
import { supabaseProxy } from './config/vite/supabase.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'MYCO_']);
  return {
    plugins: [...reactPlugins(), tailwindcss(), headersPlugin(env.VITE_SUPABASE_URL)],
    // `@/` is `src/`: imports that leave their folder name the place from the root.
    // config/typescript/tsconfig.app.json and tests/support/loader.mjs say the same.
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      ...devPort(env.MYCO_DEV_PORT),
      // The app under the dev server asks its own host for Supabase (src/shared/supabase/address.ts).
      proxy: supabaseProxy(env.VITE_SUPABASE_URL),
    },
  };
});
