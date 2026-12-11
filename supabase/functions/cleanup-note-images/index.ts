import { withSupabase } from 'npm:@supabase/server@1.10.0';

export default {
  fetch: withSupabase({ auth: 'secret' }, async (request, { supabaseAdmin }) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const { data: paths, error: claimError } = await supabaseAdmin.rpc('claim_garden_note_images');
    if (claimError) {
      console.error(claimError.message);
      return Response.json({ error: 'Could not claim note images.' }, { status: 500 });
    }
    if (!paths.length) return Response.json({ removed: 0 });

    const { error: removeError } = await supabaseAdmin.storage.from('garden-note-images').remove(paths);
    if (removeError) {
      console.error(removeError.message);
      return Response.json({ error: 'Could not remove note images.' }, { status: 500 });
    }
    const { error: finishError } = await supabaseAdmin.rpc('finish_garden_note_images', { p_paths: paths });
    if (finishError) {
      console.error(finishError.message);
      return Response.json({ error: 'Could not acknowledge note images.' }, { status: 500 });
    }
    return Response.json({ removed: paths.length });
  }),
};
