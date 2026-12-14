import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { describeGround } from '@/features/drafts/hooks/draftHistory';
import type { RecordedGround } from '@/features/drafts/hooks/draftHistory';
import type { BedHistoryScope } from '@/features/drafts/types/historyPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { outlinedCard } from '@/shared/ui/classNames';

import { GroundDetails } from './GroundDetails';
import { GroundDisclosure } from './GroundDisclosure';

type Props = { ground: RecordedGround; scope: BedHistoryScope };

export function BedGroundHistory({ ground, scope }: Props) {
  const { t } = useI18n();
  return (
    <>
      <h3 className="font-semibold">{t(scope.selected ? 'draftHistory.areaGround' : 'draftHistory.ground')}</h3>
      <BedGround ground={ground} scope={scope} />
    </>
  );
}

// The chosen area, each area and the rest of the bed, or the whole bed when it has no areas.
function BedGround({ ground, scope: { bed, parts, selected } }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  if (selected)
    return (
      <div className={outlinedCard}>
        <GroundDetails details={describeGround(ground, [selected.bounds], { includePrevious: true })} bedScoped />
      </div>
    );
  if (!parts.areas.length)
    return <GroundDetails details={describeGround(ground, [bed], { includePrevious: true })} bedScoped />;
  return (
    <>
      {parts.areas.map(({ area, bounds }, index) => (
        <GroundDisclosure
          key={area.id}
          title={`${t('editor.areaNumber', { number: index + 1 })} · ${area.kind === 'unplanted' && area.name ? area.name : display.area(area, t)}`}
          details={describeGround(ground, [bounds], { includePrevious: true })}
        />
      ))}
      {parts.remainder.length > 0 && (
        <GroundDisclosure
          title={t('draftHistory.restOfBed')}
          details={describeGround(ground, parts.remainder, { includePrevious: true })}
        />
      )}
    </>
  );
}
