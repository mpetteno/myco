/*
 * The Vite plugin that swaps each replaced repository for its stand-in in this folder. A UI
 * harness adds it to its build; the stand-ins read and write `globalThis.__fixture` (see
 * fixture.ts). A module is matched by the end of its import path, as the app writes it.
 */

import { resolve } from 'node:path';

/** The repositories with a stand-in here, by file name. */
export const standIns = [
  'activityDeletionRepository',
  'activityListRepository',
  'activityRepository',
  'bedRenameRepository',
  'calendarSyncRepository',
  'careMarkRepository',
  'cataloguePhotoRepository',
  'catalogueRemovalRepository',
  'catalogueRepository',
  'completedActivityRepository',
  'composterRepository',
  'cropEditorRepository',
  'draftRepository',
  'familyRepository',
  'gardenRepository',
  'gardenTransferRepository',
  'productRepository',
  'mulchCatalogueRepository',
  'noteRepository',
  'photoRepository',
  'preparePhoto',
  'recordCorrectionRepository',
  'recordRepository',
  'recordedSeedbedRepository',
  'recordingRepository',
  'referenceRepository',
  'seedMixtureRepository',
  'translationRepository',
  'workPhotoRepository',
];

/** Swaps every repository in `standIns`, or only those in `only`. */
export const standInPlugin = (only = standIns) => ({
  name: 'repository-stand-ins',
  enforce: 'pre',
  resolveId(source) {
    const name = only.find((item) => source.endsWith('/' + item));
    return name && resolve(`tests/support/stand-ins/${name}.ts`);
  },
});
