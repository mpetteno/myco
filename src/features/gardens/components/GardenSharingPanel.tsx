import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { listGardenMembers, shareGarden, unshareGarden } from '@/features/gardens/api/sharingRepository';
import type { GardenMember } from '@/features/gardens/api/sharingRepository';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';
import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

type GardenSharingPanelProps = { gardenId: string; isOwner: boolean };

export function GardenSharingPanel({ gardenId, isOwner }: GardenSharingPanelProps) {
  const { t } = useI18n();
  const [members, setMembers] = useState<readonly GardenMember[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<GardenStorageError | null>(null);
  const showError = (problem: unknown) => setError(gardenStorageError(problem));
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    if (!isOwner) return;
    let alive = true;
    setLoading(true);
    setLoaded(false);
    setError(null);
    void listGardenMembers(gardenId)
      .then((list) => {
        if (alive) {
          setMembers(list);
          setLoaded(true);
        }
      })
      .catch((problem) => {
        if (alive) showError(problem);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [gardenId, isOwner, attempt]);

  async function change(action: () => Promise<void>, success: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setMessage('');
    try {
      await action();
      setLoaded(false);
      setMessage(success);
      setMembers(await listGardenMembers(gardenId));
      setLoaded(true);
    } catch (problem) {
      showError(problem);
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
        <Button variant="secondary" disabled={pending || loading} onClick={() => setAttempt((value) => value + 1)}>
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
