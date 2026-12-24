import type { RefObject } from 'react';

import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import type { NoteScreen } from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

// The title of each form. A delete is asked in a dialog over the list.
const formTitles = {
  new: 'notes.add',
  edit: 'notes.edit',
} as const satisfies Record<Exclude<NoteScreen['kind'], 'delete'>, TranslationKey>;

// What the header reads of the notes screen.
type HeaderNotes = Pick<
  NotesScreenState,
  'screen' | 'direct' | 'pending' | 'screenOpen' | 'goBack' | 'beforeMenu' | 'openScreen'
>;

type Props = {
  notesScreen: HeaderNotes;
  heading: RefObject<HTMLHeadingElement | null>;
  subtitle: string;
  /** Names where Back goes from the list. */
  backLabel: string | undefined;
  onClose: () => void;
  onChooseGardens: (() => void) | undefined;
};

/** The notes screen's header: its title, Back, and the add button or the phone's menu. */
export function NotesHeader({ notesScreen, heading, subtitle, backLabel, onClose, onChooseGardens }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const { direct, pending, screenOpen, goBack } = notesScreen;
  const kind = notesScreen.screen?.kind;
  const form = kind === 'delete' ? undefined : kind;

  return (
    <PageHeader
      back={
        <BackButton
          label={form && !direct ? t('notes.backToNotes') : (backLabel ?? t('editor.backGarden'))}
          onClick={form ? goBack : onClose}
          disabled={pending}
        />
      }
      actions={
        phoneLayout ? (
          <HeaderMenu
            helpTopic="observations"
            phoneMenu
            onChooseGardens={onChooseGardens}
            disabled={pending}
            beforeNavigate={screenOpen ? notesScreen.beforeMenu : undefined}
          />
        ) : (
          !form && (
            <Button type="button" onClick={() => notesScreen.openScreen({ kind: 'new' })}>
              {t('notes.add')}
            </Button>
          )
        )
      }
    >
      <PageTitle ref={heading} title={t(form ? formTitles[form] : 'notes.title')} subtitle={subtitle} />
    </PageHeader>
  );
}
