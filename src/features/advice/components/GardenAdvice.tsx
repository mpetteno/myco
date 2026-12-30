import { useState } from 'react';

import { adviceDay, comingPeriod, periodOf } from '@/domain/advice/advicePeriod';
import type { GardenAdviceProps } from '@/features/advice/types/gardenAdvice';
import { gardenAdviceButton, gardenAdvicePanel } from '@/features/advice/utils/advicePanel';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SelectField } from '@/shared/ui/SelectField';

import { BedCropIdeas } from './BedCropIdeas';
import { PeriodField } from './PeriodField';

export function GardenAdvice({ garden, gardenId, selectedBedId, selection, onClose, onOpenBed }: GardenAdviceProps) {
  const { t } = useI18n();
  const today = useToday();
  const [period, setPeriod] = useState(() => (selection ? periodOf(selection.date) : comingPeriod(today)));
  const date = adviceDay(period, today);
  const [bedChoice, setBedChoice] = useState(selection?.bedId);
  const bed = garden.beds.find((bed) => bed.id === (bedChoice ?? selectedBedId));
  return (
    <EditorSidebar id={gardenAdvicePanel} title={t('editor.advice')} focusTarget={gardenAdviceButton} onClose={onClose}>
      <PeriodField id="advice-period" value={period} onChoose={setPeriod} />
      {garden.beds.length ? (
        <>
          <SelectField
            id="advice-bed"
            label={t('editor.bed')}
            value={bed?.id ?? ''}
            onChange={(event) => setBedChoice(event.target.value)}
          >
            <option value="">{t('planning.chooseBed')}</option>
            {garden.beds.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          {bed && (
            <BedCropIdeas
              key={bed.id}
              bed={bed}
              areaChoice={selection?.bedId === bed.id ? selection.areaId : undefined}
              date={date}
              location={garden.location}
              gardenId={gardenId}
              onOpenBed={onOpenBed}
            />
          )}
        </>
      ) : (
        <p className="text-sm">{t('planning.emptyBeds')}</p>
      )}
    </EditorSidebar>
  );
}
