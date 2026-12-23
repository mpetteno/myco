/*
 * Edge Functions deploy with the versions in their deno.json, while the type
 * check (`tsc -p supabase/functions/tsconfig.json`) resolves the same packages
 * from the root package.json. Both must name the same exact version, so what is
 * deployed is what was type-checked. See docs/deployment.md, "Edge Function dependencies".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const functionsDir = join(root, 'supabase/functions');
const npmSpecifier = /^npm:((?:@[^/@]+\/)?[^@]+)@(.+)$/;

export function mismatches(manifest, importMaps) {
  const pinned = { ...manifest.devDependencies, ...manifest.dependencies };
  return Object.entries(importMaps).flatMap(([functionName, map]) =>
    Object.entries(map.imports ?? {}).flatMap(([name, specifier]) => {
      const match = npmSpecifier.exec(specifier);
      if (!match) return [`${functionName}: ${name} must map to npm:<package>@<version>, not ${specifier}`];
      const [, packageName, version] = match;
      if (pinned[packageName] === undefined) return [`${functionName}: add ${packageName} to package.json`];
      if (pinned[packageName] !== version) {
        return [
          `${functionName}: ${packageName} is ${version} in deno.json but ${pinned[packageName]} in package.json`,
        ];
      }
      return [];
    }),
  );
}

function importMaps() {
  return Object.fromEntries(
    readdirSync(functionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => [entry.name, JSON.parse(readFileSync(join(functionsDir, entry.name, 'deno.json'), 'utf8'))]),
  );
}

test('Edge Function imports pin the same versions as package.json', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.deepEqual(mismatches(manifest, importMaps()), [], 'Edit the deno.json and package.json versions together.');
});

test('the check catches drift, missing packages and non-npm specifiers', () => {
  const manifest = {
    dependencies: { '@supabase/supabase-js': '2.0.0' },
    devDependencies: { '@supabase/server': '1.0.0' },
  };
  assert.deepEqual(
    mismatches(manifest, {
      ok: {
        imports: {
          '@supabase/supabase-js': 'npm:@supabase/supabase-js@2.0.0',
          '@supabase/server': 'npm:@supabase/server@1.0.0',
        },
      },
      drift: { imports: { '@supabase/server': 'npm:@supabase/server@1.1.0' } },
      missing: { imports: { zod: 'npm:zod@3.0.0' } },
      url: { imports: { std: 'https://deno.land/std/mod.ts' } },
    }),
    [
      'drift: @supabase/server is 1.1.0 in deno.json but 1.0.0 in package.json',
      'missing: add zod to package.json',
      'url: std must map to npm:<package>@<version>, not https://deno.land/std/mod.ts',
    ],
  );
});

test(
  'every function names its supabase-js, so no package brings a newer one at a deploy',
  { todo: 'red: cleanup-photos takes the newest (Stage 9)' },
  () => {
    const named = Object.entries(importMaps()).filter(([name, { imports }]) => {
      const source = readFileSync(join(functionsDir, name, 'index.ts'), 'utf8');
      return imports['@supabase/supabase-js'] && source.includes("'@supabase/supabase-js'");
    });
    assert.deepEqual(
      named.map(([name]) => name),
      Object.keys(importMaps()),
    );
  },
);
