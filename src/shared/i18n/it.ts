/* Every Italian message by key, spread from the files in messages/: a key English has and Italian lacks does not compile. */

import type { TranslationKey } from './i18n';
import { italianAccountMessages } from './messages/accountMessages';
import { italianActivityMessages } from './messages/activityMessages';
import { italianAmendmentMessages } from './messages/amendmentMessages';
import { italianAuthMessages } from './messages/authMessages';
import { italianCalendarMessages } from './messages/calendarMessages';
import { italianCalendarSyncMessages } from './messages/calendarSyncMessages';
import { italianCanvasMessages } from './messages/canvasMessages';
import { italianCatalogueMessages } from './messages/catalogueMessages';
import { italianCatalogueTransferMessages } from './messages/catalogueTransferMessages';
import { italianCommonMessages } from './messages/commonMessages';
import { italianComposterMessages } from './messages/composterMessages';
import { italianDraftHistoryMessages } from './messages/draftHistoryMessages';
import { italianDraftMessages } from './messages/draftMessages';
import { italianEditorMessages } from './messages/editorMessages';
import { italianErrorMessages } from './messages/errorMessages';
import { italianFiltersMessages } from './messages/filtersMessages';
import { italianGardensMessages } from './messages/gardensMessages';
import { italianGardenTransferMessages } from './messages/gardenTransferMessages';
import { italianGreenManureMessages } from './messages/greenManureMessages';
import { italianGuideMessages } from './messages/guideMessages';
import { italianHarvestMessages } from './messages/harvestMessages';
import { italianLeaveMessages } from './messages/leaveMessages';
import { italianLocationMessages } from './messages/locationMessages';
import { italianMenuMessages } from './messages/menuMessages';
import { italianMulchMessages } from './messages/mulchMessages';
import { italianNotesMessages } from './messages/notesMessages';
import { italianPhoneMessages } from './messages/phoneMessages';
import { italianPhotoMessages } from './messages/photoMessages';
import { italianPlanningMessages } from './messages/planningMessages';
import { italianPlantingMessages } from './messages/plantingMessages';
import { italianPlantsMessages } from './messages/plantsMessages';
import { italianProductMessages } from './messages/productMessages';
import { italianRecordMessages } from './messages/recordMessages';
import { italianSeasonalMessages } from './messages/seasonalMessages';
import { italianSeedbedMessages } from './messages/seedbedMessages';
import { italianShortcutsMessages } from './messages/shortcutsMessages';
import { italianSuggestionsMessages } from './messages/suggestionsMessages';
import { italianTranslationMessages } from './messages/translationMessages';
import { italianWorkMessages } from './messages/workMessages';
import { italianWorkspaceMessages } from './messages/workspaceMessages';

export const it: Record<TranslationKey, string> = {
  ...italianAccountMessages,
  ...italianActivityMessages,
  ...italianAmendmentMessages,
  ...italianAuthMessages,
  ...italianCalendarMessages,
  ...italianCalendarSyncMessages,
  ...italianCanvasMessages,
  ...italianCatalogueMessages,
  ...italianCatalogueTransferMessages,
  ...italianCommonMessages,
  ...italianComposterMessages,
  ...italianDraftMessages,
  ...italianDraftHistoryMessages,
  ...italianEditorMessages,
  ...italianErrorMessages,
  ...italianFiltersMessages,
  ...italianGardensMessages,
  ...italianGardenTransferMessages,
  ...italianGreenManureMessages,
  ...italianGuideMessages,
  ...italianHarvestMessages,
  ...italianLeaveMessages,
  ...italianLocationMessages,
  ...italianMenuMessages,
  ...italianMulchMessages,
  ...italianNotesMessages,
  ...italianPhoneMessages,
  ...italianPhotoMessages,
  ...italianPlanningMessages,
  ...italianPlantingMessages,
  ...italianPlantsMessages,
  ...italianProductMessages,
  ...italianRecordMessages,
  ...italianSeasonalMessages,
  ...italianSeedbedMessages,
  ...italianShortcutsMessages,
  ...italianSuggestionsMessages,
  ...italianTranslationMessages,
  ...italianWorkMessages,
  ...italianWorkspaceMessages,
};
