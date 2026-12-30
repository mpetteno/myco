/*
 * Writes the translations a save of a catalogue form asks for, once its entries are saved: each
 * entry through save_catalogue_translations at the version the save wrote. A translation is
 * written over the version the form was showing, so one changed by someone else is refused;
 * only those of an entry copied from another are read anew, as its save may have written them
 * itself. The entry stays saved
 * whatever happens here, so a failure is answered, not thrown: the form keeps what was typed and
 * says so. See docs/localization.md, "Editing catalogue translations".
 */

import type { QueryClient } from '@tanstack/react-query';

import { readTranslationsAnew, translationsQuery } from '@/features/catalogue/api/queries';
import { saveEntryTranslations } from '@/features/catalogue/localization/api/translationRepository';
import { translationChanges } from '@/features/catalogue/localization/utils/textEdits';
import type { TextSave } from '@/features/catalogue/localization/utils/textEdits';

/** Writes the translations of the entries in `saves`, typed in `language`; false when one was not written. */
export async function saveTexts(client: QueryClient, language: string, saves: readonly TextSave[]): Promise<boolean> {
  const asked = saves.filter((save) => save.edits || save.copiedFrom);
  if (!asked.length) return true;
  try {
    const shown = await client.ensureQueryData(translationsQuery);
    const anew = asked.some((save) => save.copiedFrom) ? await readTranslationsAnew(client) : shown;
    for (const save of asked) {
      const changes = translationChanges(save.copiedFrom ? anew : shown, language, save);
      if (!changes.length) continue;
      const entry = { entity: save.entity, entry_id: save.written.id, source_version: save.written.version };
      // One entry after another: a failure leaves the rest to the next press of Save.
      await saveEntryTranslations(entry, changes);
    }
    return true;
  } catch {
    return false;
  }
}
