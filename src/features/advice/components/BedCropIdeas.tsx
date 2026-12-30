import { useMemo, useState } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { GardenAdviceProps } from '@/features/advice/types/gardenAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

import { AreaCropIdeas } from './AreaCropIdeas';
import { AreaOverview } from './AreaOverview';

export function BedCropIdeas({
  bed,
  areaChoice,
  date,
  location,
  gardenId,
  onOpenBed,
}: {
  bed: Bed;
  areaChoice?: string;
  date: string;
  location: GardenDocument['location'];
  gardenId: string;
  onOpenBed: GardenAdviceProps['onOpenBed'];
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [areaId, setAreaId] = useState(areaChoice ?? '');
  // Kept by hand: the crop ideas are worked out again for each new plan, and the compiler would make one with the area choice's labels, so a new language would work them out again.
  const plan = useMemo(() => areaPlanFromBed(bed), [bed]);
  const area = plan.areas.find((area) => area.id === areaId);
  return (
    <div className="space-y-3">
      {!!plan.areas.length && (
        <SelectField
          id="advice-area"
          label={t('workspace.area')}
          value={area?.id ?? ''}
          onChange={(event) => setAreaId(event.target.value)}
        >
          <option value="">{t('planning.chooseArea')}</option>
          {plan.areas.map((item, index) => (
            <option key={item.id} value={item.id}>
              {t('editor.areaNumber', { number: index + 1 })} · {display.area(item, t)}
            </option>
          ))}
        </SelectField>
      )}
      {(area || !plan.areas.length) && (
        <Button variant="secondary" onClick={() => onOpenBed(bed.id, area?.id, date)}>
          {t(area ? 'planning.openBedAdvice' : 'planning.openBedToAdd')}
        </Button>
      )}
      {!area && !!plan.areas.length && (
        <AreaOverview bed={bed} plan={plan} date={date} location={location} gardenId={gardenId} onChoose={setAreaId} />
      )}
      {area && (
        <AreaCropIdeas
          key={area.id}
          bed={bed}
          plan={plan}
          area={area}
          date={date}
          location={location}
          gardenId={gardenId}
        />
      )}
    </div>
  );
}
