import type { Composter } from '@/domain/layout/composter';
import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';

type Props = { view: InspectionView; composter: Composter };

/** The selected composter: its notes, its details, its fill on the day and the way to edit it. */
export function ComposterInspection({ view, composter }: Props) {
  const { t } = useI18n();
  const { scene, props } = view;
  const { inspection, screen, composters } = props;
  const { recorded, openNotes, panels } = scene;
  const target = { kind: 'composter', id: composter.id, label: composter.name } as const;
  return (
    <EditorSidebar
      open
      id="garden-composter-inspection"
      title={composter.name}
      display={{ phoneFull: true, phoneBackLabel: composters.directId ? t('phone.backToRecap') : undefined }}
      close={{
        focusTarget: gardenCanvasId,
        onClose: composters.directId ? composters.onCloseDirect : () => panels.setPanel(undefined),
      }}
    >
      {openNotes &&
        (screen.phone && composters.onNotes ? (
          <PhoneNoteActions onOpen={composters.onNotes} target={target} />
        ) : (
          <Button type="button" variant="secondary" disabled={screen.busy} onClick={() => openNotes(target)}>
            {t('notes.title')}
          </Button>
        ))}
      <ComposterDetails bin={composter} beds={scene.document?.beds ?? []} />
      {scene.saveComposters && (
        <Button
          variant="secondary"
          disabled={screen.busy}
          onClick={() => {
            panels.setRemoveError(null);
            panels.setPanel('edit-composter');
          }}
        >
          {t('composter.edit')}
        </Button>
      )}
      {recorded && (
        <ComposterFill
          key={`${scene.key}:${inspection.date}:${composter.id}`}
          gardenId={recorded.gardenId}
          binId={composter.id}
          day={inspection.date}
          disabled={screen.busy}
          layout={scene.canRecordFill ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : undefined}
          onRefresh={composters.onRefresh}
        />
      )}
    </EditorSidebar>
  );
}
