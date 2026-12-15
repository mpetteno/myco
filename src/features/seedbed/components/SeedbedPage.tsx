import { useMemo, useState } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { bufferedSowingSources, seedbedLinkKey, summarizeSeedbed } from '@/domain/seedbed/seedbed';
import type { SeedbedGroup, SeedbedPlant } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';

import { ManualSowingForm } from './ManualSowingForm';
import { SeedbedAdvice } from './SeedbedAdvice';
import { SeedbedGrid } from './SeedbedGrid';

type Props = {
  draft: GardenDocument;
  references: ReferenceData | null;
  location?: GardenLocation;
  userId: string;
  disabled: boolean;
  /** Answers whether the sowing was saved. */
  onSave: (plant: SeedbedPlant, seeds: number) => Promise<boolean>;
};

export function SeedbedPage({ draft, references, location, userId, disabled, onSave }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [editing, setEditing] = useState<{ group?: SeedbedGroup }>();
  const [adviceKey, setAdviceKey] = useState<string>();
  const summary = useMemo(() => {
    const links = new Map(draft.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
    return summarizeSeedbed(draft.beds, draft.seedbed).map((group) => {
      const sources = bufferedSowingSources(group.plant, group.sources, links, references);
      return { ...group, sources, linked: sources.reduce((total, source) => total + source.count, 0) };
    });
  }, [draft.beds, draft.seedbed, references]);
  const groups = [...summary].sort((a, b) => display.plant(a.plant).localeCompare(display.plant(b.plant), locale));
  const seeds = groups.reduce((total, group) => total + group.linked + group.manual, 0);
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
        {!groups.length && <Hint size="sm">{t('seedbed.empty')}</Hint>}
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4">
          {groups.map((group) => (
            <li
              key={group.key}
              className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
            >
              <h2 className="font-semibold break-words">{display.plant(group.plant)}</h2>
              <SeedbedGrid linked={group.linked} manual={group.manual} />
              <p className="text-sm font-medium">{t('seedbed.total', { count: group.linked + group.manual })}</p>
              {group.linked > 0 && <p className="text-sm">{t('seedbed.forGarden', { count: group.linked })}</p>}
              {group.manual > 0 && (
                <p className="text-sm">
                  <span
                    aria-hidden="true"
                    className="mr-2 inline-block size-2.5 rounded-xs bg-amber-500 align-baseline"
                  />
                  {t(group.linked ? 'seedbed.bufferCount' : 'seedbed.unassigned', { count: group.manual })}
                </p>
              )}
              {!!group.sources.length && (
                <details className="text-sm">
                  <summary className="min-h-11 cursor-pointer py-3">{t('seedbed.gardenAreas')}</summary>
                  <ul className="space-y-1 pb-2">
                    {group.sources.map((source) => (
                      <li key={JSON.stringify([source.bedId, source.areaId])}>
                        {t('seedbed.sowingSourceArea', {
                          bed: source.bedName,
                          area: source.areaNumber,
                          count: source.count,
                        })}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <Button disabled={disabled} variant="secondary" onClick={() => setEditing({ group })}>
                  {t(editLabel(group))}
                </Button>
                <Button
                  variant="secondary"
                  aria-expanded={adviceKey === group.key}
                  onClick={() => setAdviceKey(adviceKey === group.key ? undefined : group.key)}
                >
                  {t('editor.suggestions')}
                </Button>
              </div>
              {adviceKey === group.key && <SeedbedAdvice userId={userId} location={location} plant={group.plant} />}
            </li>
          ))}
        </ul>
      </div>
      {editing && (
        <Sheet
          title={editing.group ? display.plant(editing.group.plant) : t('seedbed.addManual')}
          onClose={() => setEditing(undefined)}
          phone={{ full: true }}
        >
          <ManualSowingForm
            userId={userId}
            group={editing.group}
            groups={groups}
            disabled={disabled}
            onCancel={() => setEditing(undefined)}
            onSave={async (plant, count) => {
              const saved = await onSave(plant, count);
              if (saved) setEditing(undefined);
              return saved;
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

// A crop sown for the garden gets a buffer of extra seeds; one sown by hand only is edited as such.
function editLabel(group: SeedbedGroup): TranslationKey {
  if (!group.linked) return 'seedbed.editManual';
  return group.manual ? 'seedbed.editBuffer' : 'seedbed.addBuffer';
}
