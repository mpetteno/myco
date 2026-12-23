import type { Composter } from '@/domain/layout/composter';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { ComposterDetailsPanel } from '@/features/composters/components/ComposterDetailsPanel';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { StatusText } from '@/shared/ui/StatusText';

type Props = { composter: Composter };

/** The selected composter: its notes, its details, its fill on the day and the way to edit it. */
export function ShownComposter({ composter }: Props) {
  const { t } = useI18n();
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const { shownState, screen, composters } = shown.props;
  const { recorded, openNotes, panels } = shown;
  const target = { kind: 'composter', id: composter.id, label: composter.name } as const;
  return (
    <EditorSidebar
      id="garden-composter-shown"
      title={composter.name}
      phoneBackLabel={composters.directId ? t('phone.backToRecap') : undefined}
      focusTarget={gardenCanvasId}
      onClose={commands.closeComposter}
    >
      <StatusText>{panels.composterSaved ? t('composter.composterSaved') : ''}</StatusText>
      {openNotes &&
        (screen.phoneLayout && composters.onNotes ? (
          <PhoneNoteActions onOpen={composters.onNotes} target={target} />
        ) : (
          <Button type="button" variant="secondary" disabled={screen.busy} onClick={() => openNotes(target)}>
            {t('notes.title')}
          </Button>
        ))}
      <ComposterDetailsPanel composter={composter} beds={shown.scene?.beds ?? []} />
      {shown.saveComposters && (
        <Button variant="secondary" disabled={screen.busy} onClick={commands.editComposter}>
          {t('composter.edit')}
        </Button>
      )}
      {recorded && (
        <ComposterFill
          key={`${shown.key}:${shownState.date}:${composter.id}`}
          gardenId={recorded.gardenId}
          composterId={composter.id}
          day={shownState.date}
          disabled={screen.busy}
          layout={shown.isTodaysRecord ? { id: recorded.id, version: recorded.version } : undefined}
          onRefresh={composters.onRefresh}
        />
      )}
    </EditorSidebar>
  );
}
