/*
 * Removes from Storage the photos that nothing uses. A scheduled HTTP POST calls it with the
 * project's secret API key in the `apikey` header: withSupabase refuses any other caller. A
 * batch is claimed from the database, removed from its bucket, then acknowledged, so a run that
 * fails midway is claimed again later. See docs/deployment.md, "Photo cleanup".
 */

import { withSupabase } from '@supabase/server';
// Names the version `@supabase/server` uses: without it a deploy takes the newest. See
// docs/deployment.md, "Edge Function dependencies".
import '@supabase/supabase-js';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

/**
 * Scheduled cleanup. A photo is uploaded before the note or catalogue entry that
 * uses it is saved, so some uploads are never attached and others are replaced
 * later. The database lists those once their grace period has passed; this
 * removes the stored objects and then tells the database they are gone.
 */
export default {
  fetch: withSupabase({ auth: 'secret' }, async (request, { supabaseAdmin }) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const { data: paths, error: claimError } = await supabaseAdmin.rpc('claim_expired_photos');
    if (claimError) {
      console.error(claimError.message);
      return Response.json({ error: 'Could not claim photos for cleanup.' }, { status: 500 });
    }
    if (!paths.length) return Response.json({ removed: 0 });

    // The path says which bucket holds the object.
    const catalogue = paths.filter((path: string) => path.startsWith('catalogue/'));
    const notes = paths.filter((path: string) => !path.startsWith('catalogue/'));
    for (const [bucket, group] of [
      [notesBucket, notes],
      [catalogueBucket, catalogue],
    ] as const) {
      if (!group.length) continue;
      const { error } = await supabaseAdmin.storage.from(bucket).remove(group);
      if (error) {
        console.error(error.message);
        return Response.json({ error: `Could not remove photos from ${bucket}.` }, { status: 500 });
      }
    }
    const { error: finishError } = await supabaseAdmin.rpc('finish_photo_cleanup', { p_paths: paths });
    if (finishError) {
      console.error(finishError.message);
      return Response.json({ error: 'Could not acknowledge photo cleanup.' }, { status: 500 });
    }
    return Response.json({ removed: paths.length });
  }),
};
