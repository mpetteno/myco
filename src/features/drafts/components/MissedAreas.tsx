import { scopeLabel } from '@/domain/activities/activityProposals';
import { missedRecorded } from '@/domain/activities/drafts';
import type { GardenDraft, MissedArea, MissedRecorded } from '@/domain/activities/drafts';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';

type Props = { draft: GardenDraft };

const lineClass = 'shrink-0 px-3 py-1 text-xs break-words text-stone-600 dark:text-stone-400';

/**
 * Quiet lines that name what found no room in this draft: the areas changed in an earlier draft,
 * and what was recorded in the garden; nothing without any.
 */
export function MissedAreas({ draft }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { missedAreas = [], document } = draft;
  if (!missedAreas.length) return null;
  const list = (items: readonly string[]) => formatList(items, locale);
  const area = ({ bedId, area }: Pick<MissedArea, 'bedId' | 'area'>) =>
    `${scopeLabel(document, document, { bedId, areaId: area.id }, t)} (${display.area(area, t)})`;
  function change(missed: MissedRecorded) {
    if (missed.kind === 'area') return area(missed);
    if (missed.kind === 'garden') return t('draft.missedGardenSize');
    return missed.kind === 'composter' ? t('draft.missedComposter', { name: missed.name }) : missed.name;
  }
  const recorded = missedAreas.filter(missedRecorded);
  const drafted = missedAreas.filter((missed): missed is MissedArea => !missedRecorded(missed));
  const titles = [...new Set(drafted.map(({ title }) => title))];
  return (
    <>
      {drafted.length > 0 && (
        <p className={lineClass}>{t('draft.missedAreas', { drafts: list(titles), areas: list(drafted.map(area)) })}</p>
      )}
      {recorded.length > 0 && (
        <p className={lineClass}>{t('draft.missedRecorded', { changes: list([...new Set(recorded.map(change))]) })}</p>
      )}
    </>
  );
}
