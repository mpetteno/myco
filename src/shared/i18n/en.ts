/*
 * Every English message by key, spread from the files in messages/. Its keys are the type of a
 * message key. See docs/localization.md, "Fixed frontend messages".
 */

import { accountMessages } from './messages/accountMessages';
import { activityMessages } from './messages/activityMessages';
import { amendmentMessages } from './messages/amendmentMessages';
import { authMessages } from './messages/authMessages';
import { calendarMessages } from './messages/calendarMessages';
import { calendarSyncMessages } from './messages/calendarSyncMessages';
import { canvasMessages } from './messages/canvasMessages';
import { catalogueMessages } from './messages/catalogueMessages';
import { catalogueTransferMessages } from './messages/catalogueTransferMessages';
import { commonMessages } from './messages/commonMessages';
import { composterMessages } from './messages/composterMessages';
import { draftHistoryMessages } from './messages/draftHistoryMessages';
import { draftMessages } from './messages/draftMessages';
import { editorMessages } from './messages/editorMessages';
import { errorMessages } from './messages/errorMessages';
import { filtersMessages } from './messages/filtersMessages';
import { gardensMessages } from './messages/gardensMessages';
import { gardenTransferMessages } from './messages/gardenTransferMessages';
import { greenManureMessages } from './messages/greenManureMessages';
import { guideMessages } from './messages/guideMessages';
import { harvestMessages } from './messages/harvestMessages';
import { leaveMessages } from './messages/leaveMessages';
import { locationMessages } from './messages/locationMessages';
import { menuMessages } from './messages/menuMessages';
import { mulchMessages } from './messages/mulchMessages';
import { notesMessages } from './messages/notesMessages';
import { phoneMessages } from './messages/phoneMessages';
import { photoMessages } from './messages/photoMessages';
import { planningMessages } from './messages/planningMessages';
import { plantingMessages } from './messages/plantingMessages';
import { plantsMessages } from './messages/plantsMessages';
import { productMessages } from './messages/productMessages';
import { recordMessages } from './messages/recordMessages';
import { seasonalMessages } from './messages/seasonalMessages';
import { seedbedMessages } from './messages/seedbedMessages';
import { shortcutsMessages } from './messages/shortcutsMessages';
import { suggestionsMessages } from './messages/suggestionsMessages';
import { translationMessages } from './messages/translationMessages';
import { workMessages } from './messages/workMessages';
import { workspaceMessages } from './messages/workspaceMessages';

export const en = {
  ...accountMessages,
  ...activityMessages,
  ...amendmentMessages,
  ...authMessages,
  ...calendarMessages,
  ...calendarSyncMessages,
  ...canvasMessages,
  ...catalogueMessages,
  ...catalogueTransferMessages,
  ...commonMessages,
  ...composterMessages,
  ...draftMessages,
  ...draftHistoryMessages,
  ...editorMessages,
  ...errorMessages,
  ...filtersMessages,
  ...gardensMessages,
  ...gardenTransferMessages,
  ...greenManureMessages,
  ...guideMessages,
  ...harvestMessages,
  ...leaveMessages,
  ...locationMessages,
  ...menuMessages,
  ...mulchMessages,
  ...notesMessages,
  ...phoneMessages,
  ...photoMessages,
  ...planningMessages,
  ...plantingMessages,
  ...plantsMessages,
  ...productMessages,
  ...recordMessages,
  ...seasonalMessages,
  ...seedbedMessages,
  ...shortcutsMessages,
  ...suggestionsMessages,
  ...translationMessages,
  ...workMessages,
  ...workspaceMessages,
} as const;
