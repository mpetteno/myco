import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const edgeDependencies = {
  'calendar-sync': '@supabase/supabase-js',
  'cleanup-note-images': '@supabase/server',
};

const configs = Object.entries(edgeDependencies).map(([functionName, packageName]) => {
  const version = manifest.dependencies?.[packageName] ?? manifest.devDependencies?.[packageName];
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version ?? '')) {
    throw new Error(`Pin ${packageName} to an exact version in package.json.`);
  }

  return {
    path: new URL(`supabase/functions/${functionName}/deno.json`, root),
    content: JSON.stringify({ imports: { [packageName]: `npm:${packageName}@${version}` } }, null, 2) + '\n',
  };
});

await Promise.all(configs.map(({ path, content }) => writeFile(path, content)));
