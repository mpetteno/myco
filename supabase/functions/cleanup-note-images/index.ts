import { withSupabase } from '@supabase/server';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

export default {
  fetch: withSupabase({ auth: 'secret' }, async (request, { supabaseAdmin }) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const { data: paths, error: claimError } = await supabaseAdmin.rpc('claim_garden_note_images');
    if (claimError) {
      console.error(claimError.message);
      return Response.json({ error: 'Could not claim photos for cleanup.' }, { status: 500 });
    }

    const notes = supabaseAdmin.storage.from(notesBucket);
    if (paths.length) {
      // Remove legacy objects first in case another run is still moving a retired photo.
      const { error: removeError } = await notes.remove(paths);
      if (removeError) {
        console.error(removeError.message);
        return Response.json({ error: 'Could not remove photos from the notes bucket.' }, { status: 500 });
      }
      const cataloguePaths = paths.filter((path: string) => path.startsWith('catalogue/'));
      if (cataloguePaths.length) {
        const { error } = await supabaseAdmin.storage.from(catalogueBucket).remove(cataloguePaths);
        if (error) {
          console.error(error.message);
          return Response.json({ error: 'Could not remove photos from the catalogue bucket.' }, { status: 500 });
        }
      }
      const { error: finishError } = await supabaseAdmin.rpc('finish_garden_note_images', { p_paths: paths });
      if (finishError) {
        console.error(finishError.message);
        return Response.json({ error: 'Could not acknowledge photo cleanup.' }, { status: 500 });
      }
    }

    const { data: legacyPaths, error: listError } = await supabaseAdmin.rpc('list_legacy_catalogue_photos');
    if (listError) {
      console.error(listError.message);
      return Response.json({ error: 'Could not list catalogue photos to move.' }, { status: 500 });
    }
    let moved = 0;
    for (const path of legacyPaths) {
      const { error } = await notes.move(path, path, { destinationBucket: catalogueBucket });
      if (error) console.error(error.message);
      else moved++;
    }
    return Response.json({ removed: paths.length, moved, moveFailures: legacyPaths.length - moved });
  }),
};
