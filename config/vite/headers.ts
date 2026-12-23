/*
 * The headers Cloudflare serves the app with, written into the build as `_headers`. The session is
 * kept in the browser, so the policy lets only the app's own script run and only its own Supabase
 * project be asked, and no other site can show the app inside its page. The policy is made from the
 * built page and VITE_SUPABASE_URL, so neither has to be written in it by hand.
 * See docs/deployment.md, "Security headers".
 */

import { createHash } from 'node:crypto';

import type { Plugin } from 'vite';

/** The text of `_headers` for the page `html`, whose app asks `supabaseUrl`. */
export function responseHeaders(html: string, supabaseUrl: string | undefined): string {
  const headers = {
    'Content-Security-Policy': contentPolicy(html, supabaseUrl),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  };
  return ['/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`), ''].join('\n');
}

/** Writes `_headers` next to the built page. */
export function headersPlugin(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'myco-headers',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      // Vite adds the built page to the bundle in this same step.
      order: 'post',
      handler(_options, bundle) {
        const page = bundle['index.html'];
        // A test builds one component with this configuration: no page, nothing to serve.
        if (page?.type !== 'asset') return;
        const html = typeof page.source === 'string' ? page.source : new TextDecoder().decode(page.source);
        this.emitFile({ type: 'asset', fileName: '_headers', source: responseHeaders(html, supabaseUrl) });
      },
    },
  };
}

function contentPolicy(html: string, supabaseUrl: string | undefined): string {
  const supabase = supabaseUrl?.trim();
  const rules: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", ...inlineScripts(html).map(sha256)],
    'style-src': ["'self'"],
    'connect-src': supabase ? ["'self'", new URL(supabase).origin] : ["'self'"],
    // A photo is shown from memory (blob:), and the styles hold small pictures (data:).
    'img-src': ["'self'", 'blob:', 'data:'],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(rules)
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ');
}

function inlineScripts(html: string): string[] {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script = '']) => script);
}

// How a policy names an inline script it lets run.
function sha256(script: string): string {
  return `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
}
