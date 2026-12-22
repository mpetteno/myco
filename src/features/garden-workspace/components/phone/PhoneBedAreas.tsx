import type { ComponentProps, ReactNode } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import { areaNoteTarget } from '@/domain/notes/noteModel';
import { RecordedAreaDetails } from '@/features/actual-state/components/RecordedAreaDetails';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Chevron } from '@/shared/ui/Chevron';
import { mutedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

export function PhoneBedAreas({
  bed,
  onNotes,
  areaStatistics,
}: {
  bed: Bed;
  onNotes: ComponentProps<typeof PhoneNoteActions>['onOpen'];
  areaStatistics?: (areaId: string) => ReactNode;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const areas = bed.areaPlan?.areas ?? [];
  const rowCounts = previewPlan(bed.areaPlan, bed).areas;

  return (
    <section aria-label={t('editor.areas')} className="space-y-2">
      <h2 className="text-base font-semibold">{t('editor.areas')}</h2>
      {!areas.length ? (
        <Hint size="sm">{t('phone.noRecordedAreas')}</Hint>
      ) : (
        <ul className="space-y-2">
          {areas.map((area, index) => {
            const name = display.area(area, t);
            const number = t('editor.areaNumber', { number: index + 1 });
            return (
              <li key={`${area.kind}:${area.id}`}>
                <details className="group rounded-xl border border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 break-words">
                      <span className={`block text-xs ${mutedText}`}>{number}</span>
                      <strong className="block font-semibold">{name}</strong>
                    </span>
                    <Chevron className="group-open:rotate-180" />
                  </summary>
                  <div className="space-y-3 border-t border-stone-200 p-3 dark:border-stone-700">
                    <PhoneNoteActions
                      context={number}
                      secondaryAdd
                      onOpen={onNotes}
                      target={areaNoteTarget(bed, area, name)}
                    />
                    <RecordedAreaDetails
                      area={area}
                      showName={false}
                      counts={area.kind === 'rows' ? rowCounts.get(area.id) : undefined}
                    />
                    {areaStatistics?.(area.id)}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
