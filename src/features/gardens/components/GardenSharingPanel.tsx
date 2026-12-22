import type { FormEvent } from 'react';

import { useGardenSharing } from '@/features/gardens/hooks/useGardenSharing';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

type GardenSharingPanelProps = { gardenId: string; isOwner: boolean };

export function GardenSharingPanel({ gardenId, isOwner }: GardenSharingPanelProps) {
  const { t } = useI18n();
  const sharing = useGardenSharing(gardenId, isOwner);
  const { members, reading, pending, error } = sharing;
  const unread = reading || members === undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sharing.add();
  }

  if (!isOwner)
    return (
      <Hint size="sm" className="leading-relaxed">
        {t('editor.sharingReader')}
      </Hint>
    );

  return (
    <div className="space-y-4">
      <Hint size="sm" className="leading-relaxed">
        {t('editor.sharingOwner')}
      </Hint>
      <form onSubmit={submit} className="space-y-3">
        <TextField
          id="share-email"
          label={t('editor.editorEmail')}
          type="email"
          autoCapitalize="none"
          autoCorrect="off"
          required
          value={sharing.email}
          disabled={pending || unread}
          onChange={(event) => sharing.typeEmail(event.target.value)}
        />
        <Hint>{t('editor.confirmedAccount')}</Hint>
        <Button type="submit" disabled={unread} busy={pending} busyLabel={t('editor.updating')}>
          {t('editor.addEditor')}
        </Button>
      </form>
      <SuccessText role="status">{sharing.notice && t(sharing.notice)}</SuccessText>
      <ErrorText role="alert">{error && errorText(error, t)}</ErrorText>
      {error && (
        <Button variant="secondary" disabled={pending || reading} onClick={sharing.retry}>
          {t('editor.refreshAccess')}
        </Button>
      )}
      {reading && <StatusText>{t('editor.loadingEditors')}</StatusText>}
      {members && (
        <>
          <h3 className="font-medium">{t('editor.editors', { count: members.length })}</h3>
          {members.length === 0 && <Hint size="sm">{t('editor.privateGarden')}</Hint>}
          <ul className="space-y-2">
            {members.map((member) => (
              <li
                key={member.userId}
                className="flex items-center gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700"
              >
                <span className="min-w-0 flex-1 text-sm break-all">{member.email}</span>
                <div className="shrink-0">
                  <Button
                    variant="secondary"
                    disabled={pending}
                    onClick={() => void sharing.remove(member.userId)}
                    aria-label={t('editor.removeAccess', { email: member.email })}
                  >
                    {t('editor.remove')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
