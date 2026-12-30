import { useI18n } from '@/shared/i18n/I18nProvider';
import { redoShortcut, undoShortcut } from '@/shared/keyboard/editorShortcutKeys';

import { IconButton } from './IconButton';

type Props = { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; disabled?: boolean };

export function EditHistoryActions({ canUndo, canRedo, onUndo, onRedo, disabled = false }: Props) {
  const { t } = useI18n();
  return (
    <div className="flex shrink-0">
      {[
        { label: t('editor.undo'), shortcut: undoShortcut(), available: canUndo, action: onUndo, flip: false },
        { label: t('editor.redo'), shortcut: redoShortcut(), available: canRedo, action: onRedo, flip: true },
      ].map(({ label, shortcut, available, action, flip }) => (
        <IconButton
          key={label}
          label={label}
          shortcut={shortcut}
          showLabel="wide"
          disabled={disabled || !available}
          onClick={action}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={flip ? { transform: 'scaleX(-1)' } : undefined}
          >
            <path d="M9 4 3 10l6 6M3 10h11a7 7 0 0 1 7 7v3" />
          </svg>
        </IconButton>
      ))}
    </div>
  );
}
