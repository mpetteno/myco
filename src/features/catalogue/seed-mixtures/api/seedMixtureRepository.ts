/*
 * Reads the seed mixtures with their components, in the order saved, and saves a mixture with
 * its components in one call to save_seed_mixture, naming the loaded version. A component's
 * share is a percentage of the seed weight. See docs/catalogues.md, "Seed mixtures".
 */

import { validateSeedMixture } from '@/domain/catalogue/seedMixture';
import type { SeedMixture, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { validationError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readAll } from '@/shared/supabase/paging';

export async function loadSeedMixtures(): Promise<SeedMixture[]> {
  const client = getSupabaseClient();
  const [mixtures, components] = await Promise.all([
    readAll((from, to) =>
      client.from('seed_mixtures').select('id,name,notes,version').order('name').order('id').range(from, to),
    ),
    readAll((from, to) =>
      client
        .from('seed_mixture_components')
        .select('id,mixture_id,plant_type_id,cultivar_id,weight_percent')
        .order('position')
        .order('id')
        .range(from, to),
    ),
  ]);
  for (const result of [mixtures, components]) if (result.error) throw catalogueError(result.error);
  return (mixtures.data ?? []).map((row) => ({
    ...row,
    version: Number(row.version),
    components: (components.data ?? [])
      .filter((item) => item.mixture_id === row.id)
      .map((item) => ({
        plantTypeId: item.plant_type_id,
        cultivarId: item.cultivar_id,
        percentage: Number(item.weight_percent),
      })),
  }));
}

/** Saves the mixture and returns its id. The answer is the saved row; Stage 6 patches the list from it. */
export async function saveSeedMixture(details: SeedMixtureDetails, current?: SeedMixture): Promise<string> {
  const problem = validationError((t) => validateSeedMixture(details, t));
  if (problem) throw problem;
  const { data, error } = await getSupabaseClient()
    .rpc('save_seed_mixture', {
      p_mixture_id: current?.id ?? null,
      p_expected_version: current?.version ?? null,
      p_details: { name: details.name.trim(), notes: details.notes.trim() },
      p_components: details.components.map((item) => ({
        plant_type_id: item.plantTypeId,
        cultivar_id: item.cultivarId,
        weight_percent: item.percentage,
      })),
    })
    .single();
  if (error) throw catalogueError(error);
  return (data as { id: string }).id;
}
