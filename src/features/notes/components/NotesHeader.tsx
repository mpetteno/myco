import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import type { Screen } from '@/features/notes/types/gardenNotes';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { PageHeader } from '@/shared/ui/PageHeader';

const screenTitles = {
  new: 'notes.add',
  edit: 'notes.edit',
  delete: 'notes.delete',
} as const satisfies Record<Screen['kind'], TranslationKey>;

type Props = {
  notes: NotesScreenState;
  subtitle: string;
  /** Names where Back goes from the list. */
  backLabel: string | undefined;
  phone: boolean | undefined;
  onClose: () => void;
  onChooseGardens: (() => void) | undefined;
};

/** The notes screen's header: its title, Back, and the add button or the phone's menu. */
export function NotesHeader({ notes, subtitle, backLabel, phone, onClose, onChooseGardens }: Props) {
  const { t } = useI18n();
  const { screen, direct, pending, screenOpen, goBack } = notes;

  return (
    <PageHeader
      title={t(screen ? screenTitles[screen.kind] : 'notes.title')}
      subtitle={subtitle}
      back={{
        label: screen && !direct ? t('notes.backToNotes') : (backLabel ?? t('editor.backGarden')),
        onClick: screen ? goBack : onClose,
        disabled: pending,
      }}
      actions={
        phone ? (
          <>
            <ThemeToggle />
            <WorkspaceNav
              phoneMenu
              onChooseGardens={onChooseGardens}
              disabled={pending}
              beforeNavigate={screenOpen ? notes.beforeMenu : undefined}
            />
          </>
        ) : (
          !screen && (
            <Button type="button" onClick={() => notes.openScreen({ kind: 'new' })}>
              {t('notes.add')}
            </Button>
          )
        )
      }
      heading={{ ref: notes.heading }}
    />
  );
}
