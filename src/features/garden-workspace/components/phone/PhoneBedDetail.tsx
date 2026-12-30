import { bedAsGarden } from '@/domain/gardens/gardenDocument';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { bedNoteTarget } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import { AreasInTurns } from '@/features/actual-state/components/AreasInTurns';
import { RenameBed } from '@/features/actual-state/components/RenameBed';
import type { PhoneWork } from '@/features/garden-workspace/types/phoneWorkspace';
import { GardenSummary } from '@/features/layout-editor/garden/components/GardenSummary';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneBedAreas } from './PhoneBedAreas';

type Props = {
  bed: SavedGarden['beds'][number];
  garden: SavedGarden;
  /** What draws the plant statistics of the bed and of its areas, the care of an area and the indications of the bed. */
  work: Pick<PhoneWork, 'renderPlantStatistics' | 'renderAreaCare'>;
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
  onEditBed: () => void;
  onRenameBed: SaveBedName | undefined;
  onReload: () => void;
  onMap: () => void;
};

export function PhoneBedDetail(props: Props) {
  const { bed, garden, onNotes, onEditBed, onMap } = props;
  const { renderPlantStatistics, renderAreaCare } = props.work;
  const { t } = useI18n();
  return (
    <>
      <PhoneNoteActions target={bedNoteTarget(bed)} onOpen={onNotes} />
      <GardenSummary
        garden={bedAsGarden(garden, bed)}
        scope="bed"
        phoneLayout
        afterCrops={
          <>
            <AreasInTurns bed={bed} />
            {renderPlantStatistics?.(bed.id)}
            {renderAreaCare?.(bed.id)}
            <PhoneBedAreas
              key={bed.id}
              bed={bed}
              onNotes={onNotes}
              areaStatistics={(areaId) => renderPlantStatistics?.(bed.id, areaId)}
              areaCare={(areaId) => renderAreaCare?.(bed.id, areaId)}
            />
          </>
        }
      />
      <Button variant="secondary" onClick={onEditBed}>
        {t('editor.editBed')}
      </Button>
      <RenameBed bed={bed} onSave={props.onRenameBed} onReload={props.onReload} />
      <Button variant="secondary" onClick={onMap}>
        {t('phone.viewBedMap')}
      </Button>
    </>
  );
}
