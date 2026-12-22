/*
 * Reads the seed mixtures with their components, in the order saved, and saves a mixture with
 * its components in one call to save_seed_mixture, naming the loaded version or the new id. A component's
 * share is a percentage of the seed weight. See docs/catalogues.md, "Seed mixtures".
 */

import { validateSeedMixture } from '@/domain/catalogue/seedMixture';
import type { SeedMixture, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import { validationError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { integer, optionalText, rowOf, text } from '@/shared/supabase/rows';

export async function loadSeedMixtures(): Promise<SeedMixture[]> {
  const client = getSupabaseClient();
  const [mixtures, components] = await Promise.all([
    readAll(
      (from, to) =>
        client.from('seed_mixtures').select('id,name,notes,version').order('name').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client
          .from('seed_mixture_components')
          .select('id,mixture_id,crop_id,cultivar_id,weight_percent')
          .order('position')
          .order('id')
          .range(from, to),
      catalogueTexts,
    ),
  ]);
  return mixtures.map((row) => ({
    id: text(row, 'id'),
    name: text(row, 'name'),
    notes: text(row, 'notes'),
    version: integer(row, 'version'),
    components: components
      .filter((item) => item.mixture_id === row.id)
      .map((item) => ({
        cropId: text(item, 'crop_id'),
        cultivarId: optionalText(item, 'cultivar_id') ?? null,
        percentage: Number(item.weight_percent),
      })),
  }));
}

/**
 * Saves a mixture with its components: `current` at its version, or a new one under the id
 * `created`, which the same id again writes over while it is at its first version. Answers the
 * mixture as saved.
 */
export async function saveSeedMixture(
  details: SeedMixtureDetails,
  current?: SeedMixture,
  created?: string,
): Promise<SeedMixture> {
  const problem = validationError((t) => validateSeedMixture(details, t));
  if (problem) throw problem;
  const saved = await call(
    'save_seed_mixture',
    {
      p_mixture_id: current?.id ?? created ?? null,
      p_expected_version: current?.version ?? null,
      p_details: { name: details.name.trim(), notes: details.notes.trim() },
      p_components: details.components.map((item) => ({
        crop_id: item.cropId,
        cultivar_id: item.cultivarId,
        weight_percent: item.percentage,
      })),
    },
    { oneRow: true, texts: catalogueTexts },
  );
  const row = rowOf(saved);
  // The function answers the mixture's row; its components are the ones it was sent, in order.
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    notes: text(row, 'notes'),
    version: integer(row, 'version'),
    components: details.components.map(({ cropId, cultivarId, percentage }) => ({ cropId, cultivarId, percentage })),
  };
}
