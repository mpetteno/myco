import { useState } from 'react';

import { dayKey } from '@/domain/records/gardenHistory';
import type { GardenAdviceProps } from '@/features/advice/types/gardenAdvice';
import type { AdviceView } from '@/features/advice/utils/adviceViews';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { DateField } from '@/shared/ui/DateField';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SelectField } from '@/shared/ui/SelectField';

import { AdviceTabs } from './AdviceTabs';
import { BedCropIdeas } from './BedCropIdeas';
import { UpcomingWork } from './UpcomingWork';

export const gardenAdviceButton = 'garden-advice-button';

export const gardenAdvicePanel = 'garden-advice';

export function GardenAdvice({
  garden,
  scope,
  selectedBedId,
  selection,
  draft,
  onClose,
  onOpenBed,
}: GardenAdviceProps) {
  const { t } = useI18n();
  const [view, setView] = useState<AdviceView>(selection ? 'cropIdeas' : 'upcoming');
  const [date, setDate] = useState(() => selection?.date ?? dayKey());
  const [bedChoice, setBedChoice] = useState(selection?.bedId);
  const { gardenId, revision } = scope;
  const bed = garden.beds.find((bed) => bed.id === (bedChoice ?? selectedBedId));
  return (
    <EditorSidebar
      open
      id={gardenAdvicePanel}
      title={t('editor.advice')}
      display={{ phoneFull: true }}
      close={{ focusTarget: gardenAdviceButton, onClose }}
    >
      <AdviceTabs view={view} onChange={setView} />
      {view === 'upcoming' ? (
        <UpcomingWork
          source={draft.source}
          revision={revision}
          saving={draft.saving}
          saveFailed={draft.saveFailed}
          saveConflict={draft.saveConflict}
          session={draft.session}
        />
      ) : (
        <>
          <DateField
            id="advice-date"
            label={t('suggestions.date')}
            value={date}
            onDay={setDate}
            onToday={() => setDate(dayKey())}
          />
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
                  revision={revision}
                  onOpenBed={onOpenBed}
                />
              )}
            </>
          ) : (
            <p className="text-sm">{t('planning.emptyBeds')}</p>
          )}
        </>
      )}
    </EditorSidebar>
  );
}
