import { useState } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { ManualSowing, SeedbedCrop } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { SowingFailure, TypedSowing } from '@/features/seedbed/types/typedSowing';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

import { ManualSowingForm } from './ManualSowingForm';
import { SeedbedAdvice } from './SeedbedAdvice';
import { SeedbedGrid } from './SeedbedGrid';

type Props = {
  draft: GardenDocument;
  location?: GardenLocation;
  disabled: boolean;
  /** Why the last save failed. A sowing's dialog shows it when the save was its own. */
  failure: SowingFailure;
  /** The sowing that was open when the plan was read again: its dialog opens with what was typed. */
  typed?: TypedSowing;
  /** Answers whether the sowing was saved. */
  onSave: (crop: SeedbedCrop, seeds: number) => Promise<boolean>;
};

export function SeedbedPage({ draft, location, disabled, failure, typed, onSave }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [editing, setEditing] = useState<{ group?: ManualSowing; typed?: TypedSowing } | undefined>(
    () => typed && { typed, group: sowingOf(draft, typed.crop) },
  );
  const [adviceKey, setAdviceKey] = useState<string>();
  const manualSowings = [...(draft.seedbed?.manual ?? [])].sort((a, b) =>
    display.crop(a.crop).localeCompare(display.crop(b.crop), locale),
  );
  const seeds = manualSowings.reduce((total, group) => total + group.seeds, 0);
  return (
    <section aria-label={t('seedbed.title')} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-6xl space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{t('seedbed.total', { count: seeds })}</p>
          <div>
            <Button disabled={disabled} onClick={() => setEditing({})}>
              {t('seedbed.addManual')}
            </Button>
          </div>
        </div>
        {!manualSowings.length && <Hint size="sm">{t('seedbed.empty')}</Hint>}
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4">
          {manualSowings.map((group) => {
            const key = cropSelectionKey(group.crop);
            return (
              <li
                key={key}
                className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
              >
                <h2 className="font-semibold break-words">{display.crop(group.crop)}</h2>
                <SeedbedGrid linked={0} manual={group.seeds} />
                <p className="text-sm font-medium">{t('seedbed.total', { count: group.seeds })}</p>
                <p className="text-sm">
                  <span
                    aria-hidden="true"
                    className="mr-2 inline-block size-2.5 rounded-xs bg-amber-500 align-baseline"
                  />
                  {t('seedbed.unassigned', { count: group.seeds })}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button disabled={disabled} variant="secondary" onClick={() => setEditing({ group })}>
                    {t('seedbed.editManual')}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-expanded={adviceKey === key}
                    onClick={() => setAdviceKey(adviceKey === key ? undefined : key)}
                  >
                    {t('editor.suggestions')}
                  </Button>
                </div>
                {adviceKey === key && <SeedbedAdvice location={location} crop={group.crop} />}
              </li>
            );
          })}
        </ul>
      </div>
      {editing && (
        <Sheet
          title={editing.group ? display.crop(editing.group.crop) : t('seedbed.addManual')}
          onClose={() => setEditing(undefined)}
          full
        >
          <ManualSowingForm
            opened={editing}
            groups={manualSowings}
            disabled={disabled}
            failure={failure}
            onCancel={() => setEditing(undefined)}
            onSave={async (crop, count) => {
              const saved = await onSave(crop, count);
              if (saved) setEditing(undefined);
              return saved;
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

function sowingOf(draft: GardenDocument, crop: SeedbedCrop): ManualSowing | undefined {
  return draft.seedbed?.manual.find((item) => cropSelectionKey(item.crop) === cropSelectionKey(crop));
}
