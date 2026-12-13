import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { gardenStorageError } from '../gardens/gardenErrors';
import { listGardenMembers, shareGarden, unshareGarden } from './sharingRepository';
import type { GardenMember } from './sharingRepository';

type GardenSharingPanelProps = { gardenId: string; isOwner: boolean };

export function GardenSharingPanel({ gardenId, isOwner }: GardenSharingPanelProps) {
  const { t } = useI18n();
  const [members, setMembers] = useState<GardenMember[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof gardenStorageError> | null>(null);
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
    return <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">{t('editor.sharingReader')}</p>;

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">{t('editor.sharingOwner')}</p>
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
        <p className="text-xs text-stone-600 dark:text-stone-400">{t('editor.confirmedAccount')}</p>
        <Button type="submit" disabled={pending || loading || !loaded}>
          {pending ? t('editor.updating') : t('editor.addEditor')}
        </Button>
      </form>
      <p role="status" className="text-sm text-green-800 empty:hidden dark:text-green-400">
        {message}
      </p>
      <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
        {error && (error.translationKey ? t(error.translationKey) : error.message)}
      </p>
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
          {members.length === 0 && (
            <p className="text-sm text-stone-600 dark:text-stone-400">{t('editor.privateGarden')}</p>
          )}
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
