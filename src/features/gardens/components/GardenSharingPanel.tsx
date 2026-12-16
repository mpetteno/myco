import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { shareGarden, unshareGarden } from '@/features/gardens/api/sharingRepository';
import { useGardenMembers } from '@/features/gardens/hooks/useGardenMembers';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

type GardenSharingPanelProps = { gardenId: string; isOwner: boolean };

export function GardenSharingPanel({ gardenId, isOwner }: GardenSharingPanelProps) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const list = useGardenMembers(gardenId, isOwner);
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const { members, loading, loaded, error } = list;

  async function change(action: () => Promise<void>, success: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    list.clearError();
    setMessage('');
    try {
      await action();
      setMessage(success);
      await list.reload();
    } catch (problem) {
      list.showError(problem);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change(async () => {
      await shareGarden(gardenId, email);
      setEmail('');
    }, t('editor.editorAdded'));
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
        <Button type="submit" disabled={pending || loading || !loaded}>
          {pending ? t('editor.updating') : t('editor.addEditor')}
        </Button>
      </form>
      <SuccessText role="status">{message}</SuccessText>
      <ErrorText role="alert">{error && storageErrorText(error, t)}</ErrorText>
      {error && (
        <Button variant="secondary" disabled={pending || loading} onClick={list.retry}>
          {t('editor.refreshAccess')}
        </Button>
      )}
      {loading && (
        <p role="status" className="text-sm">
          {t('editor.loadingEditors')}
        </p>
      )}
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
                    onClick={() => void change(() => unshareGarden(gardenId, member.userId), t('editor.accessRemoved'))}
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
