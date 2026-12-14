import { useState } from 'react';
import type { ReactNode } from 'react';

import type { NoteTarget } from '@/domain/notes/noteModel';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { AdjustmentForm } from './AdjustmentForm';
import { SeedbedEventDetails } from './SeedbedEventDetails';
import { SeedbedGrid } from './SeedbedGrid';

export function RecordedSeedbed({
  day,
  events,
  selectedTaskId,
  error,
  disabled,
  onRefresh,
  onAdjust,
  cropSelection,
  noteActions,
}: {
  day: string;
  events?: readonly SeedbedEvent[];
  selectedTaskId?: string;
  error?: string;
  disabled: boolean;
  onRefresh: () => void;
  onAdjust: SaveSeedbedAdjustment;
  cropSelection?: { selected?: string; onSelect: (key?: string) => void; onNotes: (target: NoteTarget) => void };
  noteActions?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [adjusting, setAdjusting] = useState(false);
  const groups = remainingInSeedbed(events ?? [], day).sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
  );
  const selected = events?.find((event) => event.taskId === selectedTaskId);
  return (
    <section
      data-recorded-seedbed
      aria-label={t('seedbed.recorded')}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            {t('seedbed.recorded')} · {day}
          </h2>
          {!!groups.length && (
            <div>
              <Button disabled={disabled || !!error} onClick={() => setAdjusting(true)}>
                {t('seedbed.recordAdjustment')}
              </Button>
            </div>
          )}
        </div>
        {noteActions}
        {error ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm">
              {error}
            </p>
            <Button variant="secondary" onClick={onRefresh}>
              {t('translation.retry')}
            </Button>
          </div>
        ) : !events ? (
          <p role="status">{t('workspace.readingVersion')}</p>
        ) : (
          <>
            {selected && <SeedbedEventDetails event={selected} />}
            {!groups.length && <p className="text-sm">{t('seedbed.noRemaining')}</p>}
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4">
              {groups.map((group) => (
                <li
                  key={group.key}
                  className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
                >
                  <h3 className="font-semibold break-words">
                    {cropSelection ? (
                      <Button
                        type="button"
                        variant="secondary"
                        aria-pressed={cropSelection.selected === group.key}
                        onClick={() =>
                          cropSelection.onSelect(cropSelection.selected === group.key ? undefined : group.key)
                        }
                      >
                        {display.plant(group.plant)}
                      </Button>
                    ) : (
                      display.plant(group.plant)
                    )}
                  </h3>
                  <SeedbedGrid linked={group.count} manual={0} />
                  <p className="text-sm font-medium">{t('seedbed.remaining', { count: group.count })}</p>
                  {cropSelection && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() =>
                        cropSelection.onNotes({
                          kind: 'seedbed_crop',
                          id: group.key,
                          label: display.plant(group.plant),
                        })
                      }
                    >
                      {t('notes.title')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {adjusting && events && (
        <AdjustmentForm events={events} initialDay={day} onClose={() => setAdjusting(false)} onSave={onAdjust} />
      )}
    </section>
  );
}
