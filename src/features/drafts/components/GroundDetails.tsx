import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { GroundSummary } from '@/features/drafts/hooks/draftHistory';
import { useHistoryDate } from '@/features/drafts/hooks/useHistoryDate';
import { useRecordedCropNames } from '@/features/drafts/hooks/useRecordedCropNames';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';

export function GroundDetails({
  details,
  bedScoped,
  hideCurrent,
}: {
  details: GroundSummary;
  bedScoped?: boolean;
  hideCurrent?: boolean;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  const cropNames = useRecordedCropNames();
  return (
    <dl className="space-y-3">
      {!hideCurrent && (
        <div>
          <dt className="font-medium">{t('draftHistory.crops')}</dt>
          <dd>{cropNames(details) || t(details.recorded ? 'draftHistory.noCrops' : 'draftHistory.noGround')}</dd>
        </div>
      )}
      {bedScoped && (
        <div>
          <dt className="font-medium">{t('draftHistory.previous')}</dt>
          <dd>
            {details.previous.length ? (
              <ul className="space-y-2">
                {details.previous.map(({ crop: plant, lastDate }) => (
                  <li key={plantSelectionKey(plant)}>
                    <div>
                      {display.plant(plant)}
                      {plant.familyName && (
                        <> · {display.field('plant_families', { id: plant.familyId }, 'name', plant.familyName)}</>
                      )}
                    </div>
                    <div className={`text-xs ${mutedText}`}>
                      {t('draftHistory.lastRecorded', { date: date(lastDate) })}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={mutedText}>{t('draftHistory.noPrevious')}</p>
            )}
          </dd>
        </div>
      )}
      {(details.recorded || details.mulch.length > 0) && (
        <div>
          <dt className="font-medium">{t('draftHistory.mulch')}</dt>
          <dd>
            {details.mulch.length ? (
              <ul>
                {details.mulch.map((area) => (
                  <li key={`${area.bedId}:${area.id}`}>
                    {area.layers.map((layer) => display.material(layer.material)).join(' → ')}
                  </li>
                ))}
              </ul>
            ) : (
              t('draftHistory.noMulch')
            )}
          </dd>
        </div>
      )}
    </dl>
  );
}
