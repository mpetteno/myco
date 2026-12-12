import { storageErrorText } from '../gardens/gardenErrors';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { User } from '@supabase/supabase-js';
import { GardenPage } from '../garden/GardenPage';
import type { SavedGarden } from '../gardens/gardenDocument';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import { PageHeader } from '../../shared/ui/PageHeader';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { WorkspaceNav } from '../../shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { TextField } from '../../shared/ui/TextField';
import { useVisualViewport } from '../../shared/hooks/useVisualViewport';
import type { GardenEventSnapshot } from './gardenHistory';
import type { HistoryDraft, HistoryDraftBridge } from './historyDraft';
import { historyDocument } from './historyDraft';
import { saveHistoricalEvent } from './historyEditingRepository';
import { historyError } from './historyRepository';

export function HistoryEditPage({ draft, current, user, onBack, onSaved, onReload }: { draft: HistoryDraft; current: SavedGarden; user: User;
  onBack: () => void; onReload: () => Promise<void>; onSaved: (event: GardenEventSnapshot) => void }) {
  const { t } = useI18n();
  const [document, setDocument] = useState(draft.document), [details, setDetails] = useState(draft.details);
  const [form, setForm] = useState(false), [discard, setDiscard] = useState(false), [valid, setValid] = useState(true);
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  const bridge = useRef<HistoryDraftBridge>(null), busy = useRef(false);
  const [eventId] = useState(() => draft.event?.id ?? crypto.randomUUID());
  const request = useRef({ key: '', id: '' });
  const viewport = useVisualViewport();
  const phone = usePhoneLayout();
  const dirty = !valid || JSON.stringify(document) !== JSON.stringify(draft.document) || JSON.stringify(details) !== JSON.stringify(draft.details);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function back() {
    const problem = await bridge.current?.beforeLeaving();
    if (problem) { setError(problem); setForm(true); return; }
    const changed = bridge.current && JSON.stringify(historyDocument(bridge.current.getCurrent())) !== JSON.stringify(draft.document);
    if (dirty || changed) setDiscard(true); else onBack();
  }
  async function reload() {
    if (busy.current) return;
    busy.current = true; setPending(true);
    try { await onReload(); } catch (problem) { setError(storageErrorText(historyError(problem), t)); }
    finally { busy.current = false; setPending(false); }
  }
  async function review() {
    if (!valid || busy.current || !bridge.current) return;
    const problem = await bridge.current.beforeLeaving();
    if (problem) { setError(problem); return; }
    setDocument(historyDocument(bridge.current.getCurrent())); setForm(true);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current) return;
    const key = JSON.stringify([document, details]);
    if (request.current.key !== key) request.current = { key, id: crypto.randomUUID() };
    busy.current = true; setPending(true); setError('');
    try { onSaved(await saveHistoricalEvent(current.id, draft, document, details, eventId, request.current.id)); }
    catch (problem) { const error = historyError(problem); setError(storageErrorText(error, t)); setConflict(error.conflict); }
    finally { busy.current = false; setPending(false); }
  }
  const style = { height: viewport.heightPx, '--editor-height': `calc(${viewport.heightPx}px - ${phone ? '0px' : '4.5rem'} - env(safe-area-inset-top))`,
    '--editor-safe-top': '0px' } as CSSProperties;
  const title = draft.event ? t('history.correct') : draft.bedId ? t('history.pastBed') : t('history.pastGarden');
  const reviewAction = <Button width={phone ? 'auto' : 'full'} disabled={!valid || pending} onClick={() => void review()}>{t('history.saveHistory')}</Button>;
  return <div style={style} className="overflow-hidden bg-stone-50 pt-[env(safe-area-inset-top)] font-sans text-stone-900 dark:bg-stone-950 dark:text-stone-100">
    {!phone && <PageHeader tone="draft" headingAs="h2" title={title}
      subtitle={t('history.draftSubtitle', { date: details.date })}
      back={{ label: t('record.back'), disabled: pending, onClick: () => void back() }}
      actions={reviewAction} />}
    <GardenPage garden={{ ...current, ...draft.document }} user={user} historyDraft={{ bedId: draft.bedId, bridge, onValidityChange: setValid }}
      renderHeader={phone ? context => <><PageHeader tone="draft" title={context.title ?? title}
        back={{ label: !draft.bedId && context.back ? context.backLabel ?? t('editor.backGarden') : t('record.back'),
          disabled: pending || context.disabled, onClick: !draft.bedId && context.back ? context.back : () => void back() }}
        actions={<><ThemeToggle /><WorkspaceNav user={user} disabled={pending || dirty} /></>} />
        <div className="phone-editor-controls">
          <p className="text-sm">{t('history.draftSubtitle', { date: details.date })}</p>
          {reviewAction}{context.actions}{context.status}
        </div>
      </> : undefined}
      onSaved={(next) => setDocument(historyDocument(next))} pickerOpen={form || discard} onChooseGardens={() => {}} onReload={async () => {}} onDiscardChanges={() => {}} />
    {form && <Sheet phoneFull title={draft.event ? t('history.saveCorrected') : t('history.addRecord')} dismissible={!pending} onClose={() => setForm(false)}>
      <form onSubmit={save} className="space-y-4">
        {draft.basis && <p className="text-sm text-stone-600 dark:text-stone-400">{draft.basis}</p>}
        <p className="text-sm text-stone-600 dark:text-stone-400">{t('history.saveHelp')}</p>
        <TextField id="history-edit-date" label={t('history.recordDate')} type="date" required min="0001-01-01" max="9999-12-31" value={details.date} disabled={pending} onChange={(event) => setDetails({ ...details, date: event.target.value })} />
        <TextField id="history-edit-title" label={t('timeline.title')} required maxLength={120} value={details.title} disabled={pending} onChange={(event) => setDetails({ ...details, title: event.target.value })} />
        <TextField id="history-edit-notes" label={t('record.notes')} maxLength={2000} value={details.notes} disabled={pending} onChange={(event) => setDetails({ ...details, notes: event.target.value })} />
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error} {t('history.draftKept')}</p>}
        {conflict && draft.event && <Button type="button" variant="secondary" disabled={pending} onClick={() => void reload()}>{t('history.reloadDiscard')}</Button>}
        <div data-phone-form-actions><Button type="submit" disabled={pending}>{t('history.saveRecord')}</Button></div>
      </form>
    </Sheet>}
    {discard && <Sheet title={t('history.discardQuestion')} onClose={() => setDiscard(false)}><div className="space-y-3">
      <p className="text-sm">{t('history.draftNotRecorded')}</p>
      <Button variant="danger" onClick={onBack}>{t('history.discardDraft')}</Button>
      <Button variant="secondary" onClick={() => setDiscard(false)}>{t('history.keepEditing')}</Button>
    </div></Sheet>}
  </div>;
}
