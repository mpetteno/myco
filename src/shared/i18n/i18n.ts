import { italianCatalogueTransferMessages } from '../../features/catalogue/catalogueTransferMessages';
import { italianComposterMessages } from '../../features/composters/composterMessages';
import { italianNoteMessages } from '../../features/garden-notes/noteMessages';
import { italianGreenManureMessages } from '../../features/garden-timeline/greenManureMessages';
import { italianPhoneMessages } from '../../features/garden-timeline/phoneMessages';
import { italianPlantOutcomeMessages } from '../../features/garden-timeline/plantOutcomeMessages';
import { italianGroundMessages } from '../../features/ground-work/groundMessages';
import { italianGuideMessages } from '../../features/guide/guideMessages';
import { italianMulchMessages } from '../../features/mulch/mulchMessages';
import { italianSeedbedMessages } from '../../features/seedbed/seedbedMessages';
import { italianPlanningMessages } from '../../features/suggestions/planningMessages';
import {
  italianAdviceReferenceMessages,
  italianSuggestionMessages,
} from '../../features/suggestions/suggestionMessages';
import { italianTaskWorkMessages } from '../../features/work-calendar/taskWorkMessages';
import { italianCatalogueMessages } from './catalogueMessages';
import { italianEditorMessages } from './editorMessages';
import { en } from './en';
import { italianGardenWorkspaceMessages } from './gardenWorkspaceMessages';
import { italianLanguageMessages } from './languageMessages';
import { italianPlantingValidationMessages } from './plantingValidationMessages';
import { italianTimelineMessages } from './timelineMessages';
import { italianCalendarSyncMessages, italianUiMessages } from './uiMessages';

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

export function createI18n(requestedLocale: string, messages: Catalogues = catalogues) {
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

export const english = createI18n('en').t;
