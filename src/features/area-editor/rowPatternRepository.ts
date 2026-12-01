import { getSupabaseClient } from '../../shared/supabase/client';

// A pure validator probe checks schema availability without reading or writing gardens.
export async function loadRowPatternSupport(): Promise<boolean> {
  const { data, error } = await getSupabaseClient().rpc('myco_pattern_row_candidates', { area: {} });
  return !error && Number(data) === -1;
}

export async function loadInRowPatternSupport(): Promise<boolean> {
  const { data, error } = await getSupabaseClient().rpc('myco_in_row_pattern_support');
  return !error && data === true;
}
