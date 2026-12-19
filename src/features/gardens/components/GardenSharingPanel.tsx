import { useState } from 'react';
import type { FormEvent } from 'react';

import { shareGarden, unshareGarden } from '@/features/gardens/api/sharingRepository';
import { useGardenMembers } from '@/features/gardens/hooks/useGardenMembers';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

type GardenSharingPanelProps = { gardenId: string; isOwner: boolean };

// A change to who may edit: an editor added by email, or one removed.
type AccessChange = { readonly email: string } | { readonly userId: string };

export function GardenSharingPanel({ gardenId, isOwner }: GardenSharingPanelProps) {
  const { t } = useI18n();
  const list = useGardenMembers(gardenId, isOwner);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const { members, loading, loaded, error } = list;
  // The change, then the list read again: both are part of the save, so a failed read shows too.
  const access = useSave<AccessChange, void>({
    name: 'garden sharing',
    save: async (wanted) => {
      if ('email' in wanted) {
        await shareGarden(gardenId, wanted.email);
        setEmail('');
      } else await unshareGarden(gardenId, wanted.userId);
      setMessage(t('email' in wanted ? 'editor.editorAdded' : 'editor.accessRemoved'));
      await list.reload();
    },
  });
  const pending = access.pending;

  async function change(wanted: AccessChange) {
    if (pending) return;
    list.clearError();
    setMessage('');
    const outcome = await access.run(wanted);
    if (outcome.status === 'failed') list.showError(outcome.failure);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change({ email });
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
          value={email}
          disabled={pending || loading || !loaded}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Hint>{t('editor.confirmedAccount')}</Hint>
        <Button type="submit" disabled={loading || !loaded} busy={pending} busyLabel={t('editor.updating')}>
          {t('editor.addEditor')}
        </Button>
      </form>
      <SuccessText role="status">{message}</SuccessText>
      <ErrorText role="alert">{error && errorText(error, t)}</ErrorText>
      {error && (
        <Button variant="secondary" disabled={pending || loading} onClick={list.retry}>
          {t('editor.refreshAccess')}
        </Button>
      )}
      {loading && <StatusText>{t('editor.loadingEditors')}</StatusText>}
      {loaded && (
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
                    onClick={() => void change({ userId: member.userId })}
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
