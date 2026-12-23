import { useId, useState } from 'react';

import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

import type { LeaveGuard } from './leaveGuards';

type Props = {
  /** The form asked about, while one is left. */
  guard: LeaveGuard | null;
  signingOut: boolean;
  /** The answer runs. */
  saving: boolean;
  failure: DataError | undefined;
  onLeave: (answer: { save: boolean }) => void;
  onStay: () => void;
};

/**
 * Asks to save, discard or stay: an alert dialog described by what it says. A sign-out refused
 * once the forms were answered leaves its reason to read.
 */
export function LeavePrompt({ guard, signingOut, saving, failure, onLeave, onStay }: Props) {
  const { t } = useI18n();
  const refused = signingOut && !guard && !!failure;
  const question = useId();
  // The answer that runs saves: only its button says so.
  const [saves, setSaves] = useState(false);
  function answer(chosen: { save: boolean }) {
    setSaves(chosen.save);
    onLeave(chosen);
  }
  return (
    <Sheet
      title={t(refused ? 'account.signOut' : 'leave.title')}
      role="alertdialog"
      aria-describedby={question}
      dismissible={!saving}
      onClose={onStay}
    >
      <div className="space-y-3">
        <div id={question} className="space-y-3">
          {!refused && <p>{guard?.saveUnavailable ?? guard?.help ?? t('leave.help')}</p>}
          {failure && <StatusText alert>{errorText(failure, t)}</StatusText>}
        </div>
        {!refused && (
          <>
            <Button
              disabled={saving || guard?.pending || !!guard?.saveUnavailable}
              busy={saving && saves}
              busyLabel={t('common.saving')}
              onClick={() => answer({ save: true })}
            >
              {t('leave.save')}
            </Button>
            <Button variant="danger" disabled={saving || guard?.pending} onClick={() => answer({ save: false })}>
              {t('leave.discard')}
            </Button>
          </>
        )}
        <Button variant="secondary" disabled={saving} onClick={onStay}>
          {t('leave.stay')}
        </Button>
      </div>
    </Sheet>
  );
}
