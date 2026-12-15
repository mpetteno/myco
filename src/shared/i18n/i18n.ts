/*
 * The languages of the interface and the function that writes a message. Italian is assembled
 * here from the Italian half of each message file. A message a language lacks is shown in
 * English, a regional locale uses its parent ('it-IT' reads 'it'), and {name} takes the value
 * passed for it. See docs/localization.md, "Fixed frontend messages".
 */

import { en } from './en';
import { italianCatalogueMessages } from './messages/catalogueMessages';
import { italianCatalogueTransferMessages } from './messages/catalogueTransferMessages';
import { italianComposterMessages } from './messages/composterMessages';
import { italianEditorMessages } from './messages/editorMessages';
import { italianGardenWorkspaceMessages } from './messages/gardenWorkspaceMessages';
import { italianGreenManureMessages } from './messages/greenManureMessages';
import { italianGroundMessages } from './messages/groundMessages';
import { italianGuideMessages } from './messages/guideMessages';
import { italianLanguageMessages } from './messages/languageMessages';
import { italianMulchMessages } from './messages/mulchMessages';
import { italianNoteMessages } from './messages/noteMessages';
import { italianPhoneMessages } from './messages/phoneMessages';
import { italianPlanningMessages } from './messages/planningMessages';
import { italianPlantingValidationMessages } from './messages/plantingValidationMessages';
import { italianPlantOutcomeMessages } from './messages/plantOutcomeMessages';
import { italianSeedbedMessages } from './messages/seedbedMessages';
import { italianAdviceReferenceMessages, italianSuggestionMessages } from './messages/suggestionMessages';
import { italianTaskWorkMessages } from './messages/taskWorkMessages';
import { italianTimelineMessages } from './messages/timelineMessages';
import { italianCalendarSyncMessages, italianUiMessages } from './messages/uiMessages';

export type TranslationKey = keyof typeof en;

export type Messages = Partial<Record<TranslationKey, string>>;

export type Catalogues = Record<string, Messages>;

export type Translator = (key: TranslationKey, values?: Record<string, string | number>) => string;

export const catalogues: Catalogues = {
  en,
  it: {
    ...italianPlantOutcomeMessages,
    ...italianPhoneMessages,
    ...italianTaskWorkMessages,
    ...italianUiMessages,
    ...italianCalendarSyncMessages,
    ...italianGroundMessages,
    ...italianNoteMessages,
    ...italianGardenWorkspaceMessages,
    ...italianLanguageMessages,
    ...italianTimelineMessages,
    ...italianCatalogueMessages,
    ...italianCatalogueTransferMessages,
    ...italianEditorMessages,
    ...italianPlantingValidationMessages,
    ...italianSuggestionMessages,
    ...italianPlanningMessages,
    ...italianAdviceReferenceMessages,
    ...italianSeedbedMessages,
    ...italianGreenManureMessages,
    ...italianGuideMessages,
    ...italianComposterMessages,
    ...italianMulchMessages,
  },
};

/** The language in use and the function that writes its messages. */
export type I18n = { locale: string; t: Translator };

/** English whatever the reader's language: the default of validators, and the text an error keeps for the log. */
export const english = createI18n('en').t;

export function createI18n(requestedLocale: string, messages: Catalogues = catalogues): I18n {
  let locale = 'en';
  try {
    let candidate = Intl.getCanonicalLocales(requestedLocale)[0] ?? 'en';
    while (candidate) {
      const match = Object.keys(messages).find((key) => key.toLowerCase() === candidate.toLowerCase());
      if (match) {
        locale = match;
        break;
      }
      candidate = candidate.split('-').slice(0, -1).join('-');
    }
  } catch {
    /* Invalid or unsupported locales use English. */
  }
  const t: Translator = (key, values = {}) =>
    (messages[locale]?.[key] ?? en[key]).replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : placeholder,
    );
  return { locale, t };
}
