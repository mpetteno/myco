import type { ComponentProps, ReactNode } from 'react';

import { TURNS_MARK } from '@/domain/catalogue/areaPlantNames';
import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import { areaNoteTarget } from '@/domain/notes/notes';
import { RecordedAreaDetails } from '@/features/actual-state/components/RecordedAreaDetails';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, raisedGround } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';

export function PhoneBedAreas({
  bed,
  onNotes,
  areaStatistics,
  areaCare,
}: {
  bed: Bed;
  onNotes: ComponentProps<typeof PhoneNoteActions>['onOpen'];
  areaStatistics?: (areaId: string) => ReactNode;
  /** The care of an area, under its statistics. */
  areaCare?: (areaId: string) => ReactNode;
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
                <Disclosure
                  className={raisedGround}
                  title={
                    <>
                      <span className={`block text-xs font-normal ${mutedText}`}>{number}</span>
                      <strong className="block font-semibold break-words">
                        {/* The sign of the drawings; the words are in the details below and in the bed's Turns. */}
                        {area.kind === 'rows' && area.succession && <span aria-hidden="true">{TURNS_MARK}</span>}
                        {name}
                      </strong>
                    </>
                  }
                >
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
                  {areaCare?.(area.id)}
                </Disclosure>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
